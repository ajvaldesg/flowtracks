import { create } from 'zustand';
import type { ApprovalRequest } from '../domain/approvals';
import type { WorkflowExecution } from '../domain/execution';

interface ExecutionStore {
  executions: WorkflowExecution[];
  approvals: ApprovalRequest[];
  setSnapshot: (executions: WorkflowExecution[], approvals: ApprovalRequest[]) => void;
  reset: () => void;
}

export const useExecutionStore = create<ExecutionStore>((set) => ({
  executions: [],
  approvals: [],
  setSnapshot: (executions, approvals) => set({ executions, approvals }),
  reset: () => set({ executions: [], approvals: [] }),
}));

/** Active executions keep their trains on the map; terminal ones move to history. */
export function selectActiveExecutions(state: {
  executions: WorkflowExecution[];
}): WorkflowExecution[] {
  return state.executions.filter(
    (execution) => !['completed', 'failed', 'cancelled'].includes(execution.status),
  );
}

export function selectHistory(state: { executions: WorkflowExecution[] }): WorkflowExecution[] {
  return state.executions
    .filter((execution) => ['completed', 'failed', 'cancelled'].includes(execution.status))
    .sort((a, b) => (b.completedAt ?? b.createdAt) - (a.completedAt ?? a.createdAt));
}

export function selectPendingApprovals(state: { approvals: ApprovalRequest[] }): ApprovalRequest[] {
  return state.approvals.filter((request) => request.status === 'pending');
}

export function selectExecutionById(id: string | undefined) {
  return (state: { executions: WorkflowExecution[] }): WorkflowExecution | undefined =>
    id ? state.executions.find((execution) => execution.id === id) : undefined;
}
