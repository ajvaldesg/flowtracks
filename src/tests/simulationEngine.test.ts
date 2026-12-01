import { describe, expect, it } from 'vitest';
import { defaultWorkflow } from '../config/defaultWorkflow';
import { SimulationEngine } from '../engine/simulationEngine';

function advanceUntil(
  engine: SimulationEngine,
  predicate: (engine: SimulationEngine) => boolean,
  { step = 200, maxSteps = 1500 } = {},
): boolean {
  for (let index = 0; index < maxSteps; index += 1) {
    if (predicate(engine)) return true;
    engine.advance(step);
  }
  return predicate(engine);
}

describe('simulation engine', () => {
  it('is deterministic for the same seed and step sequence', () => {
    const a = new SimulationEngine(defaultWorkflow, 'build-retry');
    const b = new SimulationEngine(defaultWorkflow, 'build-retry');
    for (let index = 0; index < 200; index += 1) {
      a.advance(250);
      b.advance(250);
    }
    const snapshotA = a.getSnapshot();
    const snapshotB = b.getSnapshot();
    expect(snapshotA.simTime).toBe(snapshotB.simTime);
    expect(snapshotA.events.map((event) => [event.id, event.type, event.timestamp])).toEqual(
      snapshotB.events.map((event) => [event.id, event.type, event.timestamp]),
    );
  });

  it('pauses the clock and emits nothing while paused', () => {
    const engine = new SimulationEngine(defaultWorkflow, 'concurrent');
    engine.advance(2000);
    const events = engine.getSnapshot().events.length;
    engine.pause();
    engine.advance(10000);
    expect(engine.getSnapshot().simTime).toBe(2000);
    expect(engine.getSnapshot().events.length).toBe(events);
    engine.resume();
    engine.advance(500);
    expect(engine.getSnapshot().simTime).toBe(2500);
  });

  it('applies simulation speed to the clock', () => {
    const engine = new SimulationEngine(defaultWorkflow, 'happy-path');
    engine.advance(1000);
    expect(engine.getSnapshot().simTime).toBe(1000);
    engine.setSpeed(2);
    engine.advance(1000);
    expect(engine.getSnapshot().simTime).toBe(3000);
  });

  it('fails the first build, retries through the return track and finishes', () => {
    const engine = new SimulationEngine(defaultWorkflow, 'build-retry');
    const sawFailure = advanceUntil(engine, (instance) =>
      instance.getSnapshot().events.some((event) => event.type === 'stage.failed'),
    );
    expect(sawFailure).toBe(true);

    const afterFailure = engine.getSnapshot();
    const retrying = afterFailure.events.some((event) => event.type === 'stage.retrying');
    expect(retrying).toBe(true);

    const finished = advanceUntil(engine, (instance) =>
      instance.getSnapshot().executions.some((execution) => execution.status === 'completed'),
    );
    expect(finished).toBe(true);

    const execution = engine.getSnapshot().executions[0]!;
    expect(execution.retries).toBeGreaterThanOrEqual(1);
    expect(execution.currentStageId).toBe('production');
    expect(execution.outcome).toBe('success');
    expect(execution.stageStates.build?.attempts).toBeGreaterThanOrEqual(2);
  });

  it('waits for a human decision, then continues and completes when approved', () => {
    const engine = new SimulationEngine(defaultWorkflow, 'waiting-approval');
    const waiting = advanceUntil(engine, (instance) =>
      instance.getSnapshot().executions.some((execution) => execution.status === 'waiting'),
    );
    expect(waiting).toBe(true);

    const pending = engine
      .getSnapshot()
      .approvals.filter((request) => request.status === 'pending');
    expect(pending).toHaveLength(1);

    engine.submitApproval(pending[0]!.id, 'approved', 'Ship it');
    const decided = engine.getSnapshot();
    expect(decided.approvals[0]!.status).toBe('approved');
    expect(decided.executions[0]!.status).not.toBe('waiting');
    expect(decided.events.some((event) => event.type === 'approval.approved')).toBe(true);

    const completed = advanceUntil(engine, (instance) =>
      instance.getSnapshot().executions.some((execution) => execution.status === 'completed'),
    );
    expect(completed).toBe(true);
  });

  it('routes a rejection from Human Approval back to Code Review', () => {
    const engine = new SimulationEngine(defaultWorkflow, 'waiting-approval');
    advanceUntil(engine, (instance) =>
      instance.getSnapshot().executions.some((execution) => execution.status === 'waiting'),
    );
    const request = engine.getSnapshot().approvals[0]!;
    engine.submitApproval(request.id, 'rejected', 'Not ready');

    engine.advance(1600);
    const execution = engine.getSnapshot().executions[0]!;
    expect(execution.currentStageId).toBe('review');
    expect(execution.stageStates.approval?.status).toBe('failed');
    expect(engine.getSnapshot().events.some((event) => event.type === 'approval.rejected')).toBe(
      true,
    );
  });

  it('supports five simultaneous executions', () => {
    const engine = new SimulationEngine(defaultWorkflow, 'concurrent');
    engine.advance(14000);
    const snapshot = engine.getSnapshot();
    expect(snapshot.executions.length).toBe(5);
    expect(snapshot.stats.inFlight).toBeGreaterThanOrEqual(4);
    expect(snapshot.executions.map((execution) => execution.id)).toEqual([
      'RUN-1042',
      'RUN-1043',
      'RUN-1044',
      'RUN-1045',
      'RUN-1046',
    ]);
  });

  it('applies the security recovery route back to Build', () => {
    const engine = new SimulationEngine(defaultWorkflow, 'security-rejection');
    advanceUntil(engine, (instance) =>
      instance
        .getSnapshot()
        .events.some((event) => event.type === 'stage.failed' && event.stageId === 'security'),
    );
    const snapshot = engine.getSnapshot();
    const execution = snapshot.executions[0]!;
    expect(
      snapshot.events.some(
        (event) => event.stageId === 'security' && event.type === 'stage.failed',
      ),
    ).toBe(true);
    expect(execution.status).toBe('retrying');
    expect(execution.transition?.to).toBe('build');
  });
});

describe('conditional docs-only bypass', () => {
  it('routes the docs-only release through review and scans the normal one', () => {
    const engine = new SimulationEngine(defaultWorkflow, 'docs-only');
    for (let index = 0; index < 400; index += 1) engine.advance(250);

    const events = engine.getSnapshot().events;
    const routedTo = (executionId: string) =>
      events
        .filter((event) => event.type === 'stage.queued' && event.executionId === executionId)
        .map((event) => String(event.metadata.routeId ?? ''));

    const docsRun = routedTo('RUN-1042');
    const normalRun = routedTo('RUN-1043');

    expect(docsRun).toContain('tests-review-docs');
    expect(docsRun).not.toContain('tests-security');
    expect(normalRun).toContain('tests-security');
    expect(normalRun).not.toContain('tests-review-docs');

    const visited = (executionId: string) =>
      new Set(
        events
          .filter((event) => event.executionId === executionId)
          .map((event) => event.stageId)
          .filter(Boolean),
      );
    expect(visited('RUN-1042').has('security')).toBe(false);
    expect(visited('RUN-1043').has('security')).toBe(true);
  });

  it('carries the docsOnly flag on the execution metadata', () => {
    const engine = new SimulationEngine(defaultWorkflow, 'docs-only');
    engine.advance(2600);
    const executions = Object.values(engine.getSnapshot().executions);
    expect(executions).toHaveLength(2);
    const docs = executions.find((execution) => execution.metadata.docsOnly === 'true');
    expect(docs?.id).toBe('RUN-1042');
    expect(executions.find((execution) => execution.id === 'RUN-1043')?.metadata.docsOnly).toBeUndefined();
  });
});
