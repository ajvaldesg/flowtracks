import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { defaultWorkflow } from '../config/defaultWorkflow';
import type { WorkflowExecution } from '../domain/execution';
import {
  RAIL_HEIGHT,
  buildCity3DModel,
  cameraFraming,
  containerColor,
  headingForTangent,
  sampleRoutePoints,
  trainConsist,
  trainPlacements,
} from '../renderers/city3d/model';
import { productFloors, buildingKindFor } from '../renderers/railroad/city';

function execution(
  id: string,
  overrides: Partial<WorkflowExecution> = {},
): WorkflowExecution {
  return {
    id,
    workflowId: 'software-delivery',
    status: 'running',
    createdAt: 0,
    currentStageId: 'build',
    stageStates: {},
    retries: 0,
    metadata: {},
    ...overrides,
  };
}

const model = buildCity3DModel(defaultWorkflow);

describe('city 3D model', () => {
  it('maps every district to a 3D station on the plan', () => {
    expect(model.stations).toHaveLength(defaultWorkflow.nodes.length);
    for (const station of model.stations) {
      expect(station.kind).toBe(
        buildingKindFor(defaultWorkflow.nodes.find((node) => node.id === station.nodeId)!),
      );
      expect(Number.isFinite(station.position.x)).toBe(true);
      expect(Number.isFinite(station.position.z)).toBe(true);
      expect(station.halfWidth).toBeGreaterThan(20);
      expect(station.yard.z).toBeGreaterThan(station.position.z);
    }
    expect(model.stations.find((station) => station.nodeId === 'production')?.kind).toBe('product');
  });

  it('samples a route cubic into rail-height points', () => {
    const route = model.layout.routes['build-tests']!;
    const points = sampleRoutePoints(route, model.offset, 12);
    expect(points).toHaveLength(13);
    for (const point of points) {
      expect(point.y).toBe(RAIL_HEIGHT);
    }
    expect(points[0]!.x).toBeCloseTo(route.p0.x - model.offset.x, 5);
    expect(points[0]!.z).toBeCloseTo(route.p0.y - model.offset.z, 5);
    expect(points.at(-1)!.x).toBeCloseTo(route.p3.x - model.offset.x, 5);
    expect(points.at(-1)!.z).toBeCloseTo(route.p3.y - model.offset.z, 5);
  });

  it('builds a Catmull-Rom curve for every workflow route', () => {
    expect(model.routes.length).toBe(Object.keys(model.layout.routes).length);
    for (const route of model.routes) {
      expect(route.curve.getLength()).toBeGreaterThan(0);
      const mid = route.curve.getPointAt(0.5);
      expect(Number.isFinite(mid.x)).toBe(true);
      expect(Number.isFinite(mid.z)).toBe(true);
    }
  });

  it('frames the whole plan with a perspective camera', () => {
    const framing = cameraFraming(900, 500, 1.6);
    expect(framing.distance).toBeGreaterThan(300);
    expect(framing.position.y).toBeGreaterThan(framing.position.z * 0.5);
    expect(framing.position.y / framing.position.z).toBeCloseTo(
      Math.tan((38 * Math.PI) / 180),
      4,
    );
    expect(framing.target).toEqual({ x: 0, y: -12, z: 0 });
    // Closer frames for narrow panels keep the city visible.
    expect(cameraFraming(900, 500, 1.6).distance).toBeGreaterThan(
      cameraFraming(400, 300, 0.6).distance * 0.5,
    );
  });

  it('derives deterministic container colours and consist length', () => {
    const run = execution('RUN-1042');
    const consist = trainConsist(run);
    expect(consist.cars).toBe(3);
    expect(consist.containers).toHaveLength(3);
    expect(containerColor('RUN-1042')).toBe(containerColor('RUN-1042'));
    expect(trainConsist(execution('RUN-1042', { retries: 2 })).cars).toBe(4);
  });

  it('maps completed releases to tower floors 0/1/5/14', () => {
    const make = (count: number) =>
      Array.from({ length: count }, (_, index) =>
        execution(`RUN-${index}`, { status: 'completed' }),
      );
    expect(productFloors(make(0))).toBe(0);
    expect(productFloors(make(1))).toBe(1);
    expect(productFloors(make(5))).toBe(5);
    expect(productFloors(make(20))).toBe(14);
  });

  it('places trains along the curve from the simulation clock', () => {
    const route = model.layout.routes['build-tests']!;
    const travelling = execution('RUN-2000', {
      transition: {
        from: 'build',
        to: 'tests',
        routeId: 'build-tests',
        startAt: 1000,
        endAt: 3000,
        reason: 'success',
      },
    });
    expect(route).toBeDefined();

    const start = trainPlacements(model, [travelling], 1000)[0]!;
    const middle = trainPlacements(model, [travelling], 2000)[0]!;
    const end = trainPlacements(model, [travelling], 3000)[0]!;

    expect(start.position.y).toBeCloseTo(RAIL_HEIGHT + 1.6, 5);
    expect(start.progress).toBeCloseTo(0, 5);
    expect(middle.progress).toBeCloseTo(0.5, 5);
    expect(end.progress).toBeCloseTo(1, 5);
    expect(middle.position.x).not.toBeCloseTo(start.position.x, 1);
    expect(middle.showLabel).toBe(true);
    expect(end.showLabel).toBe(false);
  });

  it('parks idle trains in the district yard', () => {
    const docked = execution('RUN-2001', { currentStageId: 'security' });
    const placement = trainPlacements(model, [docked], 5000)[0]!;
    const station = model.stations.find((item) => item.nodeId === 'security')!;
    expect(placement.docked).toBe(true);
    expect(placement.position.x).toBeCloseTo(station.yard.x, 5);
    expect(placement.position.z).toBeCloseTo(station.yard.z, 5);
    expect(placement.showLabel).toBe(true);
  });

  it('points the locomotive (+X) along the rail tangent', () => {
    const forward = new Vector3();
    for (const route of model.routes) {
      let previous: number | null = null;
      for (let step = 0; step <= 40; step += 1) {
        const t = Math.min(0.999, Math.max(0.001, step / 40));
        const tangent = route.curve.getTangentAt(t);
        const heading = headingForTangent(tangent);
        forward.set(Math.cos(heading), 0, -Math.sin(heading));
        const expected = new Vector3(tangent.x, 0, tangent.z).normalize();
        expect(forward.dot(expected)).toBeGreaterThan(0.999);

        if (previous !== null) {
          let delta = Math.abs(heading - previous);
          if (delta > Math.PI) delta = 2 * Math.PI - delta;
          // No wrap-around jumps; real curves may still turn quickly.
          expect(delta).toBeLessThan(0.6);
        }
        previous = heading;
      }
    }
  });

  it('uses the tangent heading for travelling trains', () => {
    const route = model.layout.routes['tests-security']!;
    const travelling = execution('RUN-3002', {
      transition: {
        from: 'tests',
        to: 'security',
        routeId: 'tests-security',
        startAt: 0,
        endAt: 4000,
        reason: 'success',
      },
    });
    const placement = trainPlacements(model, [travelling], 2000)[0]!;
    const curve = model.routes.find((item) => item.routeId === 'tests-security')!;
    const tangent = curve.curve.getTangentAt(0.5);
    const expected = new Vector3(Math.cos(placement.heading), 0, -Math.sin(placement.heading));
    expect(expected.dot(new Vector3(tangent.x, 0, tangent.z).normalize())).toBeGreaterThan(0.99);
    // Only yaw is produced; consumers apply it on the Y axis.
    expect(Number.isFinite(placement.heading)).toBe(true);
    expect(route).toBeDefined();
  });

  it('keeps the plan centred in three space', () => {
    const xs = model.stations.map((station) => station.position.x);
    const zs = model.stations.map((station) => station.position.z);
    expect(Math.min(...xs)).toBeLessThan(0);
    expect(Math.max(...xs)).toBeGreaterThan(0);
    expect(Math.min(...zs)).toBeLessThan(0);
    expect(Math.max(...zs)).toBeGreaterThan(0);
  });
});
