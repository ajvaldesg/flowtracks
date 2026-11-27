import type { WorkflowExecution } from '../domain/execution';
import type { WorkflowDefinition } from '../domain/workflow';

export interface StageLoad {
  nodeId: string;
  label: string;
  active: number;
  waiting: number;
  failed: number;
  totalVisits: number;
}

export function computeStageLoad(
  workflow: WorkflowDefinition,
  executions: WorkflowExecution[],
): StageLoad[] {
  return workflow.nodes.map((node) => {
    let active = 0;
    let waiting = 0;
    let failed = 0;
    let totalVisits = 0;

    for (const execution of executions) {
      const stage = execution.stageStates[node.id];
      if (stage) totalVisits += 1;
      if (execution.transition) {
        if (execution.transition.to === node.id) active += 1;
        continue;
      }
      if (execution.currentStageId !== node.id) continue;
      if (execution.status === 'running') active += 1;
      else if (execution.status === 'waiting') waiting += 1;
      else if (execution.status === 'failed') failed += 1;
    }

    return { nodeId: node.id, label: node.label, active, waiting, failed, totalVisits };
  });
}

/** Bottleneck = the busiest stage, only reported when contention is real. */
export function findBottleneck(
  workflow: WorkflowDefinition,
  executions: WorkflowExecution[],
): string | undefined {
  const loads = computeStageLoad(workflow, executions).filter(
    (load) => load.active + load.waiting >= 2,
  );
  if (loads.length === 0) return undefined;
  loads.sort((a, b) => b.active + b.waiting - (a.active + a.waiting));
  return loads[0]?.nodeId;
}

export function formatDuration(milliseconds: number): string {
  if (!Number.isFinite(milliseconds) || milliseconds <= 0) return '0:00';
  const totalSeconds = Math.round(milliseconds / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

export function formatEventClock(milliseconds: number): string {
  const totalSeconds = Math.max(0, milliseconds) / 1000;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = (totalSeconds % 60).toFixed(1).padStart(4, '0');
  return `${minutes}:${seconds}`;
}

export function formatSimClock(milliseconds: number): string {
  return formatDuration(milliseconds);
}
