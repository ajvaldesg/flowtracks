import type { WorkflowEvent } from '../../domain/events';
import type { ProviderAdapter, ProviderFetchOptions } from '../types';

const DEMO_EVENTS: WorkflowEvent[] = [
  {
    id: 'mock-evt-1',
    timestamp: 0,
    type: 'execution.created',
    executionId: 'RUN-9001',
    workflowId: 'software-delivery',
    status: 'queued',
    summary: 'RUN-9001 created by mock provider',
    metadata: { provider: 'mock' },
    correlationId: 'RUN-9001',
  },
  {
    id: 'mock-evt-2',
    timestamp: 1200,
    type: 'stage.started',
    executionId: 'RUN-9001',
    workflowId: 'software-delivery',
    stageId: 'build',
    status: 'running',
    summary: 'Build started',
    metadata: { provider: 'mock', attempt: 1 },
    correlationId: 'RUN-9001',
  },
];

/**
 * Mock provider: the MVP's demonstration adapter. It returns synthetic events
 * and makes no network calls. It exists to prove the adapter boundary; the
 * simulation engine is the primary data source today.
 */
export class MockProvider implements ProviderAdapter {
  readonly id = 'mock';
  readonly name = 'Synthetic demo provider';
  readonly capabilities = {
    liveStream: false,
    historicalReplay: true,
    approvals: true,
    logs: false,
  };

  private connected = false;

  async connect(): Promise<{ connected: boolean; accountLabel?: string }> {
    this.connected = true;
    return { connected: true, accountLabel: 'demo@synthetic.invalid' };
  }

  async fetchEvents(options: ProviderFetchOptions = {}): Promise<WorkflowEvent[]> {
    if (!this.connected) throw new Error('MockProvider is not connected.');
    return DEMO_EVENTS.filter((event) => {
      if (options.executionId && event.executionId !== options.executionId) return false;
      if (options.since !== undefined && event.timestamp < options.since) return false;
      if (options.until !== undefined && event.timestamp > options.until) return false;
      return true;
    }).slice(0, options.limit ?? DEMO_EVENTS.length);
  }

  async disconnect(): Promise<void> {
    this.connected = false;
  }
}
