import type { StageExecution, WorkflowExecution } from '../domain/execution';
import type { WorkflowEvent } from '../domain/events';

export interface ReplayResult {
  executions: Record<string, WorkflowExecution>;
  contradictions: string[];
  eventCount: number;
}

function ensureStage(execution: WorkflowExecution, stageId: string): StageExecution {
  const stage = execution.stageStates[stageId];
  if (stage) return stage;
  const created: StageExecution = { nodeId: stageId, status: 'pending', attempts: 0 };
  execution.stageStates[stageId] = created;
  return created;
}

function metadataString(event: WorkflowEvent, key: string): string | undefined {
  const value = event.metadata[key];
  return typeof value === 'string' ? value : undefined;
}

/**
 * Rebuild execution state from an event log. Replay never invents timings that
 * are not present in events; it reconstructs status, stage progression and
 * retry bookkeeping so historical executions can be inspected deterministically.
 */
export function replayEvents(events: WorkflowEvent[]): ReplayResult {
  const executions: Record<string, WorkflowExecution> = {};
  const contradictions: string[] = [];
  let lastTimestamp = -1;

  for (const event of events) {
    if (event.timestamp < lastTimestamp) {
      contradictions.push(
        `Event ${event.id} is out of order (${event.timestamp} < ${lastTimestamp}).`,
      );
    }
    lastTimestamp = Math.max(lastTimestamp, event.timestamp);

    let execution = executions[event.executionId];
    if (!execution) {
      if (event.type !== 'execution.created') {
        contradictions.push(`Event ${event.id} references unknown execution ${event.executionId}.`);
      }
      execution = {
        id: event.executionId,
        workflowId: event.workflowId,
        status: 'queued',
        createdAt: event.timestamp,
        stageStates: {},
        retries: 0,
        metadata: {
          title: metadataString(event, 'title'),
          branch: metadataString(event, 'branch'),
          commitSha: metadataString(event, 'commitSha'),
        },
      };
      executions[event.executionId] = execution;
    }

    switch (event.type) {
      case 'execution.created': {
        execution.status = 'queued';
        execution.createdAt = event.timestamp;
        break;
      }
      case 'execution.started': {
        execution.status = 'running';
        execution.startedAt = event.timestamp;
        break;
      }
      case 'stage.queued': {
        if (event.stageId) {
          const stage = ensureStage(execution, event.stageId);
          if (stage.status === 'pending') stage.status = 'queued';
        }
        break;
      }
      case 'stage.started': {
        if (!event.stageId) break;
        const stage = ensureStage(execution, event.stageId);
        stage.status = 'running';
        stage.startedAt = event.timestamp;
        stage.attempts += 1;
        execution.currentStageId = event.stageId;
        execution.status = 'running';
        break;
      }
      case 'stage.completed':
      case 'deployment.completed': {
        if (!event.stageId) break;
        const stage = ensureStage(execution, event.stageId);
        stage.status = 'passed';
        stage.completedAt = event.timestamp;
        if (stage.startedAt !== undefined) stage.durationMs = event.timestamp - stage.startedAt;
        break;
      }
      case 'stage.failed': {
        if (!event.stageId) break;
        const stage = ensureStage(execution, event.stageId);
        stage.status = 'failed';
        stage.completedAt = event.timestamp;
        stage.error = metadataString(event, 'reason');
        break;
      }
      case 'stage.retrying': {
        execution.status = 'retrying';
        const retry = event.metadata.retry;
        if (typeof retry === 'number') execution.retries = Math.max(execution.retries, retry);
        break;
      }
      case 'approval.requested': {
        if (!event.stageId) break;
        const stage = ensureStage(execution, event.stageId);
        stage.status = 'waiting';
        stage.startedAt ??= event.timestamp;
        execution.status = 'waiting';
        execution.currentStageId = event.stageId;
        const approvalId = metadataString(event, 'approvalId');
        if (approvalId) execution.approvalId = approvalId;
        break;
      }
      case 'approval.approved': {
        execution.status = 'running';
        if (event.stageId) {
          const stage = ensureStage(execution, event.stageId);
          stage.status = 'passed';
          stage.completedAt = event.timestamp;
        }
        break;
      }
      case 'approval.rejected':
      case 'changes.requested': {
        execution.status = 'retrying';
        if (event.stageId) {
          const stage = ensureStage(execution, event.stageId);
          stage.status = 'failed';
          stage.completedAt = event.timestamp;
        }
        break;
      }
      case 'deployment.started': {
        execution.status = 'running';
        break;
      }
      case 'execution.completed': {
        execution.status = 'completed';
        execution.outcome = 'success';
        execution.completedAt = event.timestamp;
        if (event.stageId) {
          const stage = ensureStage(execution, event.stageId);
          stage.status = 'passed';
          stage.completedAt = event.timestamp;
          execution.currentStageId = event.stageId;
        }
        break;
      }
      case 'execution.failed': {
        execution.status = 'failed';
        execution.outcome = 'failure';
        execution.completedAt = event.timestamp;
        break;
      }
    }
  }

  return { executions, contradictions, eventCount: events.length };
}
