import { describe, expect, it } from 'vitest';
import type { WorkflowEvent } from '../domain/events';
import { filterEvents, useUiStore } from '../stores/uiStore';
import { MockProvider } from '../providers/mock/MockProvider';

const events: WorkflowEvent[] = [
  {
    id: 'EVT-1',
    timestamp: 0,
    type: 'execution.created',
    executionId: 'RUN-1',
    workflowId: 'wf',
    status: 'queued',
    summary: 'created',
    metadata: {},
    correlationId: 'RUN-1',
  },
  {
    id: 'EVT-2',
    timestamp: 100,
    type: 'stage.failed',
    executionId: 'RUN-1',
    workflowId: 'wf',
    stageId: 'build',
    status: 'failed',
    summary: 'failed',
    metadata: {},
    correlationId: 'RUN-1',
  },
  {
    id: 'EVT-3',
    timestamp: 200,
    type: 'approval.requested',
    executionId: 'RUN-2',
    workflowId: 'wf',
    stageId: 'approval',
    status: 'waiting',
    summary: 'approval',
    metadata: {},
    correlationId: 'RUN-2',
  },
];

const baseFilters = { executionId: 'all', stageId: 'all', status: 'all', group: 'all' } as const;

describe('event filtering', () => {
  it('filters by execution, stage and status', () => {
    expect(filterEvents(events, { ...baseFilters, executionId: 'RUN-2' })).toHaveLength(1);
    expect(filterEvents(events, { ...baseFilters, stageId: 'build' })).toHaveLength(1);
    expect(filterEvents(events, { ...baseFilters, status: 'waiting' })).toHaveLength(1);
  });

  it('groups approval and stage events', () => {
    expect(
      filterEvents(events, { ...baseFilters, group: 'approval' }).map((event) => event.id),
    ).toEqual(['EVT-3']);
    expect(
      filterEvents(events, { ...baseFilters, group: 'stage' }).map((event) => event.id),
    ).toEqual(['EVT-2']);
  });

  it('updates filters and selection in the UI store', () => {
    useUiStore.getState().resetFilters();
    useUiStore.getState().setFilter('group', 'approval');
    expect(useUiStore.getState().eventFilters.group).toBe('approval');

    useUiStore.getState().selectExecution('RUN-1');
    expect(useUiStore.getState().selectedExecutionId).toBe('RUN-1');
    expect(useUiStore.getState().detailsOpen).toBe(true);
    useUiStore.getState().closeDetails();
    expect(useUiStore.getState().selectedExecutionId).toBeUndefined();
    expect(useUiStore.getState().detailsOpen).toBe(false);
  });
});

describe('mock provider adapter', () => {
  it('requires a connection and normalises demo events', async () => {
    const provider = new MockProvider();
    await expect(provider.fetchEvents()).rejects.toThrow('not connected');
    const connection = await provider.connect();
    expect(connection.connected).toBe(true);
    const fetched = await provider.fetchEvents({ executionId: 'RUN-9001' });
    expect(fetched.length).toBeGreaterThan(0);
    expect(fetched.every((event) => event.executionId === 'RUN-9001')).toBe(true);
    await provider.disconnect();
  });
});
