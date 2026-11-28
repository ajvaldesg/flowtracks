import { describe, expect, it } from 'vitest';
import { defaultWorkflow } from '../config/defaultWorkflow';
import type { WorkflowExecution } from '../domain/execution';
import {
  PRODUCT_TOWER_MAX_FLOORS,
  actualTopHeight,
  buildingKindFor,
  buildingSpec,
  completedReleaseCount,
  labelHeightFor,
  litWindowMask,
  productFloors,
  productSiteActive,
} from '../renderers/railroad/city';

function execution(
  id: string,
  status: WorkflowExecution['status'],
  stage = 'build',
): WorkflowExecution {
  return {
    id,
    workflowId: 'software-delivery',
    status,
    createdAt: 0,
    currentStageId: stage,
    stageStates: {},
    retries: 0,
    metadata: {},
  };
}

const completed = (count: number) =>
  Array.from({ length: count }, (_, index) => execution(`RUN-${2000 + index}`, 'completed'));

describe('city building mapping', () => {
  it('maps every demo node to its own architecture', () => {
    expect(buildingKindFor(defaultWorkflow.nodes.find((node) => node.id === 'depot')!)).toBe(
      'warehouse',
    );
    expect(buildingKindFor(defaultWorkflow.nodes.find((node) => node.id === 'build')!)).toBe(
      'factory',
    );
    expect(buildingKindFor(defaultWorkflow.nodes.find((node) => node.id === 'tests')!)).toBe('lab');
    expect(buildingKindFor(defaultWorkflow.nodes.find((node) => node.id === 'security')!)).toBe(
      'vault',
    );
    expect(buildingKindFor(defaultWorkflow.nodes.find((node) => node.id === 'review')!)).toBe(
      'office',
    );
    expect(buildingKindFor(defaultWorkflow.nodes.find((node) => node.id === 'approval')!)).toBe(
      'civic',
    );
    expect(buildingKindFor(defaultWorkflow.nodes.find((node) => node.id === 'deploy')!)).toBe(
      'logistics',
    );
    expect(buildingKindFor(defaultWorkflow.nodes.find((node) => node.id === 'production')!)).toBe(
      'product',
    );
  });

  it('falls back by node type for unknown workflow ids', () => {
    expect(buildingKindFor({ id: 'custom-queue', type: 'queue' })).toBe('warehouse');
    expect(buildingKindFor({ id: 'custom-build', type: 'automated' })).toBe('factory');
    expect(buildingKindFor({ id: 'custom-gate', type: 'human' })).toBe('civic');
    expect(buildingKindFor({ id: 'custom-end', type: 'terminal' })).toBe('office');
  });

  it('gives each architecture a positive reserved height', () => {
    for (const node of defaultWorkflow.nodes) {
      const spec = buildingSpec(buildingKindFor(node));
      expect(spec.height).toBeGreaterThan(20);
      expect(spec.name.length).toBeGreaterThan(3);
    }
  });
});

describe('product tower floors', () => {
  it('counts only completed releases', () => {
    const executions = [
      execution('RUN-1', 'completed'),
      execution('RUN-2', 'running'),
      execution('RUN-3', 'failed'),
      execution('RUN-4', 'completed'),
      execution('RUN-5', 'waiting'),
    ];
    expect(completedReleaseCount(executions)).toBe(2);
  });

  it.each([
    [0, 0],
    [1, 1],
    [5, 5],
    [13, 13],
    [14, 14],
    [15, 14],
    [40, 14],
  ])('maps %i completed releases to %i floors', (releases, floors) => {
    expect(productFloors(completed(releases))).toBe(floors);
  });

  it('never exceeds the tower cap', () => {
    expect(productFloors(completed(60))).toBe(PRODUCT_TOWER_MAX_FLOORS);
  });

  it('grows the silhouette with the floors but stays capped', () => {
    expect(actualTopHeight('product', 0)).toBeLessThan(actualTopHeight('product', 1));
    expect(actualTopHeight('product', 5)).toBeLessThan(actualTopHeight('product', 9));
    expect(actualTopHeight('product', 14)).toBe(actualTopHeight('product', 40));
    expect(labelHeightFor('product', 0)).toBe(buildingSpec('product').height);
  });

  it('detects an active construction site from real stage state', () => {
    expect(productSiteActive([execution('RUN-9', 'running', 'deploy')])).toBe(true);
    expect(productSiteActive([execution('RUN-9', 'running', 'production')])).toBe(true);
    expect(productSiteActive([execution('RUN-9', 'completed', 'production')])).toBe(false);
    expect(productSiteActive([execution('RUN-9', 'running', 'tests')])).toBe(false);
  });

  it('lights a deterministic, bounded number of windows', () => {
    const first = litWindowMask('build', 12, 0.5);
    const second = litWindowMask('build', 12, 0.5);
    expect(first).toEqual(second);
    expect(first.filter(Boolean)).toHaveLength(6);
    expect(litWindowMask('build', 12, 0).filter(Boolean)).toHaveLength(0);
    expect(litWindowMask('build', 12, 1).filter(Boolean)).toHaveLength(12);
  });
});
