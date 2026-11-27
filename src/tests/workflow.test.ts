import { describe, expect, it } from 'vitest';
import { defaultWorkflow } from '../config/defaultWorkflow';
import { validateWorkflow } from '../domain/workflow';
import { SimulationEngine } from '../engine/simulationEngine';

describe('workflow validation', () => {
  it('accepts the default workflow definition', () => {
    const result = validateWorkflow(defaultWorkflow);
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it('rejects duplicate node ids and unknown route endpoints', () => {
    const invalid = {
      ...defaultWorkflow,
      nodes: [...defaultWorkflow.nodes, { id: 'build', label: 'Build again', type: 'automated' }],
      routes: [
        ...defaultWorkflow.routes,
        { id: 'ghost-route', from: 'build', to: 'nowhere', condition: 'success' },
      ],
    };
    const result = validateWorkflow(invalid);
    expect(result.valid).toBe(false);
    expect(result.errors.join(' ')).toContain('Duplicate node id "build"');
    expect(result.errors.join(' ')).toContain('unknown node "nowhere"');
  });

  it('rejects missing start nodes and invalid probabilities', () => {
    const invalid = {
      id: 'broken',
      name: 'Broken',
      version: '1.0',
      nodes: [{ id: 'only', label: 'Only', type: 'automated', failureProbability: 1.7 }],
      routes: [{ id: 'loop', from: 'only', to: 'only', condition: 'success' }],
      startNodeId: 'missing',
    };
    const result = validateWorkflow(invalid);
    expect(result.valid).toBe(false);
    const text = result.errors.join(' ');
    expect(text).toContain('startNodeId "missing" does not exist');
    expect(text).toContain('failureProbability must be between 0 and 1');
    expect(text).toContain('loops on itself');
  });

  it('prevents the engine from starting with an invalid workflow', () => {
    const invalid = { id: 'x', name: 'X', version: '1', nodes: [], routes: [] };
    expect(() => new SimulationEngine(invalid as never, 'happy-path')).toThrow(/Invalid workflow/);
  });

  it('rejects non-object definitions without throwing', () => {
    expect(validateWorkflow(null).valid).toBe(false);
    expect(validateWorkflow('nope').valid).toBe(false);
  });
});
