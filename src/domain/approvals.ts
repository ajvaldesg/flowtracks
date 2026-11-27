import type { WorkflowNodeType } from './workflow';

export type ApprovalDecision = 'approved' | 'rejected' | 'changes_requested';

export type ApprovalStatus = 'pending' | ApprovalDecision;

export interface ApprovalRequest {
  id: string;
  executionId: string;
  stageId: string;
  requestedAt: number;
  status: ApprovalStatus;
  decidedAt?: number;
  decidedBy?: string;
  comment?: string;
}

export interface ApprovalSubmission {
  requestId: string;
  decision: ApprovalDecision;
  comment?: string;
}

export interface StageDescriptor {
  nodeId: string;
  label: string;
  type: WorkflowNodeType;
}
