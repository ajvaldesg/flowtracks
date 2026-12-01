import type { ApprovalDecision, ApprovalRequest } from '../domain/approvals';
import type {
  ExecutionMetadata,
  ExecutionStatus,
  StageExecution,
  StageTransition,
  WorkflowExecution,
} from '../domain/execution';
import type { EventMetadata, WorkflowEvent, WorkflowEventType } from '../domain/events';
import {
  getNode,
  getStartNodeId,
  routesFrom,
  selectSuccessRoute,
  validateWorkflow,
  type WorkflowDefinition,
  type WorkflowNode,
  type WorkflowRoute,
} from '../domain/workflow';
import { EventBus } from './eventBus';
import { createRng, randomInt } from './random';
import type { SimulationScenario } from './scenarios';
import { getScenario } from './scenarios';

const TRAVEL_MS = 1600;
const RETRY_TRAVEL_MS = 1900;
const BASE_RUN_NUMBER = 1042;

export interface SimulationStats {
  created: number;
  inFlight: number;
  completed: number;
  failed: number;
  waitingForHuman: number;
  avgDurationMs: number;
  eventsProcessed: number;
}

export interface SimulationSnapshot {
  workflowId: string;
  scenarioId: string;
  simTime: number;
  running: boolean;
  speed: number;
  executions: WorkflowExecution[];
  events: WorkflowEvent[];
  approvals: ApprovalRequest[];
  stats: SimulationStats;
}

interface SpawnItem {
  at: number;
  titleIndex: number;
  metadata?: Record<string, string>;
}

interface AutoApprovalItem {
  at: number;
  requestId: string;
}

interface DueItem {
  time: number;
  kind: 'spawn' | 'arrive' | 'stage' | 'auto-approval';
  order: number;
  spawn?: SpawnItem;
  executionId?: string;
  approval?: AutoApprovalItem;
}

const KIND_ORDER: Record<DueItem['kind'], number> = {
  spawn: 0,
  arrive: 1,
  stage: 2,
  'auto-approval': 3,
};

function cloneExecution(execution: WorkflowExecution): WorkflowExecution {
  return {
    ...execution,
    metadata: { ...execution.metadata },
    transition: execution.transition ? { ...execution.transition } : undefined,
    stageStates: Object.fromEntries(
      Object.entries(execution.stageStates).map(([key, stage]) => [key, { ...stage }]),
    ),
  };
}

/**
 * Deterministic, framework-independent simulation engine.
 *
 * - The engine owns the simulation clock and emits `WorkflowEvent`s.
 * - It never imports React or touches the DOM, so it can run in tests, workers
 *   or a future backend.
 * - Stage durations, failures, retries, human gates and spawn cadence are data.
 */
export class SimulationEngine {
  readonly workflow: WorkflowDefinition;
  readonly bus = new EventBus<WorkflowEvent>();

  private scenario: SimulationScenario;
  private rng: () => number;
  private simTime = 0;
  private running = false;
  private speed = 1;
  private executions: Record<string, WorkflowExecution> = {};
  private events: WorkflowEvent[] = [];
  private approvals: Record<string, ApprovalRequest> = {};
  private spawnQueue: SpawnItem[] = [];
  private autoApprovals: AutoApprovalItem[] = [];
  private remainingFailures: Record<string, number> = {};
  private sequence = 0;
  private eventSequence = 0;
  private approvalSequence = 0;

  constructor(workflow: WorkflowDefinition, scenarioId: string) {
    const validation = validateWorkflow(workflow);
    if (!validation.valid) {
      throw new Error(`Invalid workflow definition:\n${validation.errors.join('\n')}`);
    }
    this.workflow = workflow;
    this.scenario = getScenario(scenarioId);
    this.rng = createRng(this.scenario.seed);
    this.reset(this.scenario.id);
  }

  // ------------------------------------------------------------------ lifecycle

  reset(scenarioId: string = this.scenario.id): void {
    this.scenario = getScenario(scenarioId);
    this.rng = createRng(this.scenario.seed);
    this.simTime = 0;
    this.speed = 1;
    this.executions = {};
    this.events = [];
    this.approvals = {};
    this.spawnQueue = [];
    this.autoApprovals = [];
    this.remainingFailures = { ...(this.scenario.failurePlan ?? {}) };
    this.sequence = 0;
    this.eventSequence = 0;
    this.approvalSequence = 0;
    this.running = true;
    this.seedSpawnQueue();
  }

  start(): void {
    this.reset(this.scenario.id);
  }

  pause(): void {
    this.running = false;
  }

  resume(): void {
    this.running = true;
  }

  toggle(): void {
    this.running = !this.running;
  }

  setSpeed(speed: number): void {
    if (Number.isFinite(speed) && speed > 0) this.speed = speed;
  }

  isRunning(): boolean {
    return this.running;
  }

  getSpeed(): number {
    return this.speed;
  }

  getScenarioId(): string {
    return this.scenario.id;
  }

  /** Advance the simulation clock. `deltaMs` is real time; speed is applied here. */
  advance(deltaMs: number): void {
    if (!this.running || deltaMs <= 0) return;
    const target = this.simTime + deltaMs * this.speed;
    let guard = 0;

    while (guard++ < 20000) {
      const due = this.findNextDue(target);
      if (!due) break;
      this.simTime = Math.max(this.simTime, due.time);
      this.processDue(due);
    }

    this.simTime = target;
  }

  // ------------------------------------------------------------------ approvals

  submitApproval(requestId: string, decision: ApprovalDecision, comment?: string): void {
    const request = this.approvals[requestId];
    if (!request || request.status !== 'pending') return;
    const execution = this.executions[request.executionId];
    if (!execution) return;
    const node = getNode(this.workflow, request.stageId);
    if (!node) return;

    request.status = decision;
    request.decidedAt = this.simTime;
    request.comment = comment;
    request.decidedBy = 'Operator';
    this.autoApprovals = this.autoApprovals.filter((item) => item.requestId !== requestId);

    const stage = execution.stageStates[request.stageId] ?? {
      nodeId: request.stageId,
      status: 'waiting' as const,
      attempts: 1,
    };
    execution.stageStates[request.stageId] = stage;
    stage.status = decision === 'approved' ? 'passed' : 'failed';
    stage.completedAt = this.simTime;
    stage.durationMs = stage.startedAt !== undefined ? this.simTime - stage.startedAt : undefined;
    if (decision !== 'approved') stage.error = `Human decision: ${decision.replace('_', ' ')}`;
    execution.approvalId = undefined;

    const type: WorkflowEventType =
      decision === 'approved'
        ? 'approval.approved'
        : decision === 'rejected'
          ? 'approval.rejected'
          : 'changes.requested';

    this.emit({
      type,
      execution,
      status: decision === 'approved' ? 'running' : 'retrying',
      stageId: request.stageId,
      summary:
        decision === 'approved'
          ? `${node.label} approved by operator`
          : decision === 'rejected'
            ? `${node.label} rejected by operator`
            : `Changes requested at ${node.label}`,
      metadata: { approvalId: requestId, comment },
    });

    const route = routesFrom(this.workflow, request.stageId).find((r) => r.condition === decision);
    if (!route) {
      this.failExecution(execution, `No route defined for decision "${decision}".`);
      return;
    }
    if (decision !== 'approved') execution.retries += 1;
    this.beginTravel(execution, route, decision === 'approved' ? 'approved' : 'changes_requested');
  }

  // ------------------------------------------------------------------ snapshot

  getSnapshot(): SimulationSnapshot {
    const executions = Object.values(this.executions)
      .map(cloneExecution)
      .sort((a, b) => a.createdAt - b.createdAt);

    const terminal = executions.filter((e) => e.status === 'completed');
    const avgDurationMs =
      terminal.length === 0
        ? 0
        : terminal.reduce((sum, e) => sum + ((e.completedAt ?? e.createdAt) - e.createdAt), 0) /
          terminal.length;

    return {
      workflowId: this.workflow.id,
      scenarioId: this.scenario.id,
      simTime: this.simTime,
      running: this.running,
      speed: this.speed,
      executions,
      events: this.events.map((event) => ({ ...event, metadata: { ...event.metadata } })),
      approvals: Object.values(this.approvals).map((request) => ({ ...request })),
      stats: {
        created: executions.length,
        inFlight: executions.filter((e) =>
          ['queued', 'running', 'waiting', 'blocked', 'retrying'].includes(e.status),
        ).length,
        completed: executions.filter((e) => e.status === 'completed').length,
        failed: executions.filter((e) => e.status === 'failed').length,
        waitingForHuman: executions.filter((e) => e.status === 'waiting').length,
        avgDurationMs,
        eventsProcessed: this.events.length,
      },
    };
  }

  // ------------------------------------------------------------------ scheduling

  private seedSpawnQueue(): void {
    for (let index = 0; index < this.scenario.spawnCount; index += 1) {
      this.spawnQueue.push({
        at: 600 + index * this.scenario.spawnIntervalMs,
        titleIndex: index % this.scenario.titles.length,
        metadata: this.scenario.spawnMetadata?.[index],
      });
    }
  }

  private findNextDue(limit: number): DueItem | undefined {
    const candidates: DueItem[] = [];

    for (const spawn of this.spawnQueue) {
      if (spawn.at <= limit) {
        candidates.push({ time: spawn.at, kind: 'spawn', order: KIND_ORDER.spawn, spawn });
      }
    }

    for (const approval of this.autoApprovals) {
      if (approval.at <= limit) {
        candidates.push({
          time: approval.at,
          kind: 'auto-approval',
          order: KIND_ORDER['auto-approval'],
          approval,
        });
      }
    }

    for (const execution of Object.values(this.executions)) {
      if (execution.transition && execution.transition.endAt <= limit) {
        candidates.push({
          time: execution.transition.endAt,
          kind: 'arrive',
          order: KIND_ORDER.arrive,
          executionId: execution.id,
        });
      } else if (execution.status === 'running' && execution.currentStageId) {
        const stage = execution.stageStates[execution.currentStageId];
        if (stage?.endsAt !== undefined && stage.endsAt <= limit) {
          candidates.push({
            time: stage.endsAt,
            kind: 'stage',
            order: KIND_ORDER.stage,
            executionId: execution.id,
          });
        }
      }
    }

    candidates.sort(
      (a, b) =>
        a.time - b.time ||
        a.order - b.order ||
        (a.executionId ?? '').localeCompare(b.executionId ?? ''),
    );
    return candidates[0];
  }

  private processDue(due: DueItem): void {
    if (due.kind === 'spawn' && due.spawn) {
      this.spawnQueue = this.spawnQueue.filter((item) => item !== due.spawn);
      this.createExecution(due.spawn.titleIndex, due.spawn.metadata);
      return;
    }
    if (due.kind === 'auto-approval' && due.approval) {
      this.autoApprovals = this.autoApprovals.filter((item) => item !== due.approval);
      this.submitApproval(due.approval.requestId, 'approved', 'Auto-approved by demo policy');
      return;
    }
    const execution = due.executionId ? this.executions[due.executionId] : undefined;
    if (!execution) return;
    if (due.kind === 'arrive') this.arrive(execution);
    else if (due.kind === 'stage') this.completeStage(execution);
  }

  // ------------------------------------------------------------------ execution flow

  private createExecution(titleIndex: number, extraMetadata?: Record<string, string>): void {
    const index = this.sequence;
    this.sequence += 1;
    const startNodeId = getStartNodeId(this.workflow);
    const node = getNode(this.workflow, startNodeId);
    if (!node) return;

    const { titles, authors, branches } = this.scenario;
    const metadata: ExecutionMetadata = {
      title: titles[titleIndex % titles.length],
      author: authors[index % authors.length],
      branch: branches[index % branches.length],
      commitSha:
        `${(0xc0de + index * 7919).toString(16)}${(0x4f + index * 104729).toString(16)}`.slice(
          0,
          10,
        ),
      environment: 'Demo',
      provider: 'mock',
      ...extraMetadata,
    };

    const id = `RUN-${BASE_RUN_NUMBER + index}`;
    const execution: WorkflowExecution = {
      id,
      workflowId: this.workflow.id,
      status: 'queued',
      createdAt: this.simTime,
      startedAt: this.simTime,
      currentStageId: startNodeId,
      stageStates: {},
      retries: 0,
      scenarioId: this.scenario.id,
      metadata,
    };

    this.executions[id] = execution;
    this.emit({
      type: 'execution.created',
      execution,
      status: 'queued',
      summary: `${id} queued at ${node.label}`,
      metadata: { title: metadata.title, branch: metadata.branch, commitSha: metadata.commitSha },
    });
    this.emit({
      type: 'execution.started',
      execution,
      status: 'running',
      summary: `${id} started`,
    });
    this.startStage(execution, node);
  }

  private startStage(execution: WorkflowExecution, node: WorkflowNode): void {
    const [minDuration, maxDuration] = node.durationRange ?? [2500, 3500];
    const duration = Math.max(
      300,
      Math.round(randomInt(this.rng, minDuration, maxDuration) * this.scenario.durationScale),
    );

    const existing = execution.stageStates[node.id];
    const stage: StageExecution = existing ?? { nodeId: node.id, status: 'running', attempts: 0 };
    stage.status = 'running';
    stage.attempts += 1;
    stage.startedAt = this.simTime;
    stage.durationMs = duration;
    stage.endsAt = this.simTime + duration;
    stage.completedAt = undefined;
    stage.error = undefined;
    execution.stageStates[node.id] = stage;
    execution.currentStageId = node.id;
    execution.transition = undefined;
    execution.status = 'running';

    this.emit({
      type: 'stage.started',
      execution,
      status: 'running',
      stageId: node.id,
      summary: `${node.label} started`,
      metadata: { attempt: stage.attempts, estimatedMs: duration },
    });

    if (node.deployment) {
      this.emit({
        type: 'deployment.started',
        execution,
        status: 'running',
        stageId: node.id,
        summary: `Deployment started at ${node.label}`,
      });
    }
  }

  private completeStage(execution: WorkflowExecution): void {
    const stageId = execution.currentStageId;
    if (!stageId) return;
    const node = getNode(this.workflow, stageId);
    const stage = execution.stageStates[stageId];
    if (!node || !stage) return;

    stage.completedAt = this.simTime;
    stage.durationMs = stage.startedAt !== undefined ? this.simTime - stage.startedAt : undefined;
    stage.endsAt = undefined;

    if (this.shouldFail(node)) {
      const reason =
        node.id === 'review' ? 'Review requires changes' : `${node.label} reported a failure`;
      this.handleStageFailure(execution, node, reason);
      return;
    }

    stage.status = 'passed';
    this.emit({
      type: node.deployment ? 'deployment.completed' : 'stage.completed',
      execution,
      status: 'running',
      stageId,
      summary: `${node.label} completed`,
      metadata: { durationMs: stage.durationMs, attempt: stage.attempts },
    });

    const route = selectSuccessRoute(this.workflow, node.id, execution.metadata);
    if (!route) {
      this.failExecution(execution, `No outgoing route from ${node.label}.`);
      return;
    }
    this.beginTravel(execution, route, 'success');
  }

  private handleStageFailure(
    execution: WorkflowExecution,
    node: WorkflowNode,
    reason: string,
  ): void {
    const stage = execution.stageStates[node.id]!;
    stage.status = 'failed';
    stage.completedAt = this.simTime;
    stage.error = reason;

    this.emit({
      type: 'stage.failed',
      execution,
      status: 'retrying',
      stageId: node.id,
      summary: `${node.label} failed: ${reason}`,
      metadata: { reason },
    });

    const route = this.findRecoveryRoute(node.id);
    const maxRetries = node.maxRetries ?? 2;

    if (!route || execution.retries >= maxRetries) {
      this.failExecution(
        execution,
        route
          ? `Retry limit (${maxRetries}) reached at ${node.label}.`
          : `No recovery route from ${node.label}.`,
      );
      return;
    }

    execution.retries += 1;
    this.emit({
      type: 'stage.retrying',
      execution,
      status: 'retrying',
      stageId: node.id,
      summary: `Retry ${execution.retries}/${maxRetries} scheduled from ${node.label}`,
      metadata: { retry: execution.retries, maxRetries, target: route.to },
    });
    this.beginTravel(execution, route, 'retry');
  }

  private findRecoveryRoute(nodeId: string): WorkflowRoute | undefined {
    const routes = routesFrom(this.workflow, nodeId);
    return (
      routes.find((r) => r.condition === 'failure') ??
      routes.find((r) => r.condition === 'retry') ??
      routes.find((r) => r.condition === 'changes_requested')
    );
  }

  private beginTravel(
    execution: WorkflowExecution,
    route: WorkflowRoute,
    reason: StageTransition['reason'],
  ): void {
    const target = getNode(this.workflow, route.to);
    if (!target) {
      this.failExecution(execution, `Route "${route.id}" points at an unknown node.`);
      return;
    }
    const targetStage = execution.stageStates[route.to] ?? {
      nodeId: route.to,
      status: 'pending' as const,
      attempts: 0,
    };
    targetStage.status = 'queued';
    execution.stageStates[route.to] = targetStage;

    const travelMs = reason === 'retry' ? RETRY_TRAVEL_MS : TRAVEL_MS;
    execution.transition = {
      from: route.from,
      to: route.to,
      routeId: route.id,
      startAt: this.simTime,
      endAt: this.simTime + travelMs,
      reason,
    };
    execution.status = reason === 'retry' ? 'retrying' : 'running';
    execution.currentStageId = route.from;

    this.emit({
      type: 'stage.queued',
      execution,
      status: execution.status,
      stageId: route.to,
      summary: `En route to ${target.label}`,
      metadata: { from: route.from, to: route.to, routeId: route.id },
    });
  }

  private arrive(execution: WorkflowExecution): void {
    const transition = execution.transition;
    if (!transition) return;
    const node = getNode(this.workflow, transition.to);
    execution.transition = undefined;
    if (!node) return;

    execution.currentStageId = node.id;

    if (node.type === 'terminal') {
      const stage = execution.stageStates[node.id] ?? {
        nodeId: node.id,
        status: 'passed' as const,
        attempts: 0,
      };
      stage.status = 'passed';
      stage.startedAt = this.simTime;
      stage.completedAt = this.simTime;
      execution.stageStates[node.id] = stage;
      execution.status = 'completed';
      execution.outcome = 'success';
      execution.completedAt = this.simTime;
      this.emit({
        type: 'execution.completed',
        execution,
        status: 'completed',
        stageId: node.id,
        summary: `${execution.id} arrived at ${node.label}`,
        metadata: { totalMs: this.simTime - execution.createdAt },
      });
      return;
    }

    if (node.type === 'human') {
      const stage = execution.stageStates[node.id] ?? {
        nodeId: node.id,
        status: 'waiting' as const,
        attempts: 0,
      };
      stage.status = 'waiting';
      stage.startedAt = this.simTime;
      stage.attempts = Math.max(1, stage.attempts + 1);
      execution.stageStates[node.id] = stage;
      execution.status = 'waiting';

      this.emit({
        type: 'stage.started',
        execution,
        status: 'waiting',
        stageId: node.id,
        summary: `${node.label} waiting for operator`,
      });

      this.approvalSequence += 1;
      const requestId = `APR-${this.approvalSequence}`;
      const request: ApprovalRequest = {
        id: requestId,
        executionId: execution.id,
        stageId: node.id,
        requestedAt: this.simTime,
        status: 'pending',
      };
      this.approvals[requestId] = request;
      execution.approvalId = requestId;

      this.emit({
        type: 'approval.requested',
        execution,
        status: 'waiting',
        stageId: node.id,
        summary: `Approval required from ${node.label}`,
        metadata: { approvalId: requestId, title: execution.metadata.title },
      });

      if (this.scenario.approvalMode === 'auto') {
        this.autoApprovals.push({
          at: this.simTime + (this.scenario.autoApproveDelayMs ?? 4000),
          requestId,
        });
      }
      return;
    }

    this.startStage(execution, node);
  }

  private failExecution(execution: WorkflowExecution, reason: string): void {
    execution.status = 'failed';
    execution.outcome = 'failure';
    execution.completedAt = this.simTime;
    execution.transition = undefined;
    this.emit({
      type: 'execution.failed',
      execution,
      status: 'failed',
      stageId: execution.currentStageId,
      summary: `${execution.id} failed: ${reason}`,
      metadata: { reason },
    });
  }

  private shouldFail(node: WorkflowNode): boolean {
    const remaining = this.remainingFailures[node.id] ?? 0;
    if (remaining > 0) {
      this.remainingFailures[node.id] = remaining - 1;
      return true;
    }
    const probability = node.failureProbability ?? 0;
    return probability > 0 && this.rng() < probability;
  }

  private emit(input: {
    type: WorkflowEventType;
    execution: WorkflowExecution;
    status: ExecutionStatus;
    stageId?: string;
    summary: string;
    metadata?: EventMetadata;
  }): void {
    this.eventSequence += 1;
    const event: WorkflowEvent = {
      id: `EVT-${this.eventSequence}`,
      timestamp: this.simTime,
      type: input.type,
      executionId: input.execution.id,
      workflowId: this.workflow.id,
      stageId: input.stageId,
      status: input.status,
      summary: input.summary,
      metadata: input.metadata ?? {},
      correlationId: input.execution.id,
    };
    this.events.push(event);
    this.bus.emit(event);
  }
}
