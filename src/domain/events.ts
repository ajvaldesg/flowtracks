import type { ExecutionStatus } from './execution';

export type WorkflowEventType =
  | 'execution.created'
  | 'execution.started'
  | 'stage.queued'
  | 'stage.started'
  | 'stage.completed'
  | 'stage.failed'
  | 'stage.retrying'
  | 'approval.requested'
  | 'approval.approved'
  | 'approval.rejected'
  | 'changes.requested'
  | 'deployment.started'
  | 'deployment.completed'
  | 'execution.completed'
  | 'execution.failed';

export type EventMetadata = Record<string, string | number | boolean | undefined>;

export interface WorkflowEvent {
  id: string;
  /** Simulation clock timestamp in ms (not wall-clock). */
  timestamp: number;
  type: WorkflowEventType;
  executionId: string;
  workflowId: string;
  stageId?: string;
  status: ExecutionStatus;
  summary: string;
  metadata: EventMetadata;
  correlationId: string;
}

export const EVENT_LABELS: Record<WorkflowEventType, string> = {
  'execution.created': 'Execution created',
  'execution.started': 'Execution started',
  'stage.queued': 'Stage queued',
  'stage.started': 'Stage started',
  'stage.completed': 'Stage completed',
  'stage.failed': 'Stage failed',
  'stage.retrying': 'Retry scheduled',
  'approval.requested': 'Approval requested',
  'approval.approved': 'Approval approved',
  'approval.rejected': 'Approval rejected',
  'changes.requested': 'Changes requested',
  'deployment.started': 'Deployment started',
  'deployment.completed': 'Deployment completed',
  'execution.completed': 'Execution completed',
  'execution.failed': 'Execution failed',
};

export const EVENT_GROUPS = ['all', 'stage', 'approval', 'execution', 'deployment'] as const;
export type EventGroup = (typeof EVENT_GROUPS)[number];

export function eventGroup(type: WorkflowEventType): Exclude<EventGroup, 'all'> {
  if (type.startsWith('approval') || type === 'changes.requested') return 'approval';
  if (type.startsWith('deployment')) return 'deployment';
  if (type.startsWith('stage')) return 'stage';
  return 'execution';
}
