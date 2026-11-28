import type { WorkflowEvent } from '../domain/events';
import type { WorkflowExecution } from '../domain/execution';
import type { WorkflowDefinition } from '../domain/workflow';

/**
 * Renderer contract. A renderer receives workflow data plus normalised domain
 * state and must not know how provider data was obtained. Additional worlds
 * (factory, airport, cloud city, topology) implement the same props.
 */
export interface WorkflowRendererProps {
  workflow: WorkflowDefinition;
  executions: WorkflowExecution[];
  events: WorkflowEvent[];
  selectedExecutionId?: string;
  onExecutionSelect: (executionId: string) => void;
  onNodeSelect: (nodeId: string) => void;
  /** Simulation clock in ms; motion is derived from it, never from wall time. */
  simTime: number;
  /** Presentation zoom for the map (1 = fit). Not domain state. */
  viewScale?: number;
  reducedMotion?: boolean;
}
