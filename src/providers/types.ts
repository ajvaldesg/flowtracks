import type { WorkflowEvent } from '../domain/events';
import type { WorkflowDefinition } from '../domain/workflow';

export interface ProviderFetchOptions {
  since?: number;
  until?: number;
  executionId?: string;
  limit?: number;
}

export interface ProviderCapabilities {
  liveStream: boolean;
  historicalReplay: boolean;
  approvals: boolean;
  logs: boolean;
}

/**
 * Provider contract. Adapters normalise external telemetry into internal
 * `WorkflowEvent`s. Provider-specific fields belong in `event.metadata`, never
 * in the core domain model. Tokens and authentication belong in a backend, not
 * inside the renderer or this contract.
 */
export interface ProviderAdapter {
  readonly id: string;
  readonly name: string;
  readonly capabilities: ProviderCapabilities;
  connect(): Promise<{ connected: boolean; accountLabel?: string }>;
  /** Optional workflow discovery; providers without a native workflow return undefined. */
  discoverWorkflow?(): Promise<WorkflowDefinition | undefined>;
  fetchEvents(options?: ProviderFetchOptions): Promise<WorkflowEvent[]>;
  /** Optional live stream. Adapters without streaming can omit it. */
  subscribe?(onEvent: (event: WorkflowEvent) => void): () => void;
  disconnect(): Promise<void>;
}
