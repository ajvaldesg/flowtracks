import { describe, expect, it } from 'vitest';
import { defaultWorkflow } from '../config/defaultWorkflow';
import { replayEvents } from '../engine/replayEngine';
import { SimulationEngine } from '../engine/simulationEngine';
import type { WorkflowEvent } from '../domain/events';

describe('replay engine', () => {
  it('reconstructs execution status and stage states from the event log', () => {
    const engine = new SimulationEngine(defaultWorkflow, 'concurrent');
    for (let index = 0; index < 1200; index += 1) engine.advance(250);
    const live = engine.getSnapshot();

    const replayed = replayEvents(live.events);
    expect(replayed.contradictions).toEqual([]);
    expect(replayed.eventCount).toBe(live.events.length);

    for (const execution of live.executions) {
      const rebuilt = replayed.executions[execution.id];
      expect(rebuilt, `missing replay for ${execution.id}`).toBeDefined();
      expect(rebuilt!.status).toBe(execution.status);
      expect(rebuilt!.completedAt).toBe(execution.completedAt);
      expect(rebuilt!.retries).toBe(execution.retries);

      for (const [nodeId, stage] of Object.entries(execution.stageStates)) {
        expect(rebuilt!.stageStates[nodeId]?.status, `${execution.id}/${nodeId}`).toBe(
          stage.status,
        );
      }
    }
  });

  it('reports contradictory event logs instead of silently accepting them', () => {
    const events: WorkflowEvent[] = [
      {
        id: 'EVT-1',
        timestamp: 100,
        type: 'stage.started',
        executionId: 'RUN-9999',
        workflowId: 'software-delivery',
        stageId: 'build',
        status: 'running',
        summary: 'orphan event',
        metadata: {},
        correlationId: 'RUN-9999',
      },
      {
        id: 'EVT-2',
        timestamp: 50,
        type: 'stage.completed',
        executionId: 'RUN-9999',
        workflowId: 'software-delivery',
        stageId: 'build',
        status: 'running',
        summary: 'out of order event',
        metadata: {},
        correlationId: 'RUN-9999',
      },
    ];
    const result = replayEvents(events);
    expect(result.contradictions.join(' ')).toContain('unknown execution');
    expect(result.contradictions.join(' ')).toContain('out of order');
  });
});
