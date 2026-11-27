import type { WorkflowNodeType } from './workflow';

export type ExecutionStatus =
  'queued' | 'running' | 'waiting' | 'blocked' | 'failed' | 'retrying' | 'completed' | 'cancelled';

export type StageStatus =
  'pending' | 'queued' | 'running' | 'waiting' | 'failed' | 'passed' | 'skipped';

export interface StageExecution {
  nodeId: string;
  status: StageStatus;
  attempts: number;
  startedAt?: number;
  completedAt?: number;
  durationMs?: number;
  /** Scheduled completion on the simulation clock. */
  endsAt?: number;
  error?: string;
}

export type TransitionReason =
  'start' | 'success' | 'failure' | 'retry' | 'approved' | 'changes_requested';

/**
 * A train travelling between two stations. Always produced by an emitted event,
 * never invented by the renderer.
 */
export interface StageTransition {
  from: string;
  to: string;
  routeId: string;
  startAt: number;
  endAt: number;
  reason: TransitionReason;
}

export interface ExecutionMetadata {
  commitSha?: string;
  branch?: string;
  author?: string;
  title?: string;
  environment?: string;
  provider?: string;
  [key: string]: string | undefined;
}

export interface WorkflowExecution {
  id: string;
  workflowId: string;
  status: ExecutionStatus;
  createdAt: number;
  startedAt?: number;
  completedAt?: number;
  currentStageId?: string;
  stageStates: Record<string, StageExecution>;
  transition?: StageTransition;
  retries: number;
  approvalId?: string;
  scenarioId?: string;
  outcome?: 'success' | 'failure' | 'cancelled';
  metadata: ExecutionMetadata;
}

export interface StageDefinitionSummary {
  nodeId: string;
  label: string;
  type: WorkflowNodeType;
}

export const TERMINAL_STATUSES: ExecutionStatus[] = ['completed', 'failed', 'cancelled'];

export function isTerminalStatus(status: ExecutionStatus): boolean {
  return TERMINAL_STATUSES.includes(status);
}

export function createEmptyStage(nodeId: string): StageExecution {
  return { nodeId, status: 'pending', attempts: 0 };
}
