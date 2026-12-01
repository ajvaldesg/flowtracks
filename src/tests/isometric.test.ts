import { describe, expect, it } from 'vitest';
import { defaultWorkflow } from '../config/defaultWorkflow';
import {
  buildRailroadLayout,
  cubicPoint,
  type RouteGeometry,
} from '../renderers/railroad/railroadLayout';
import {
  ISO_COS30,
  ISO_SIN30,
  ISO_VIEWBOX_HEIGHT,
  ISO_VIEWBOX_WIDTH,
  buildIsoScene,
  convexPolygonsOverlap,
  fitIsoViewport,
  pointInPolygon,
  projectPoint,
  projectRoute,
  toScreen,
  unprojectGround,
  type IsoPoint,
} from '../renderers/railroad/isometric';

import { plotFor } from '../renderers/railroad/city';

const plots = Object.fromEntries(defaultWorkflow.nodes.map((node) => [node.id, plotFor(node)]));
const layout = buildRailroadLayout(defaultWorkflow, plots);
const labels = Object.fromEntries(defaultWorkflow.nodes.map((node) => [node.id, node.label]));

describe('isometric projection', () => {
  it('projects known coordinates with a 30° isometric basis', () => {
    expect(projectPoint({ x: 0, y: 0 })).toEqual({ x: 0, y: 0 });
    const east = projectPoint({ x: 100, y: 0 });
    expect(east.x).toBeCloseTo(100 * ISO_COS30, 12);
    expect(east.y).toBeCloseTo(100 * ISO_SIN30, 12);
    const south = projectPoint({ x: 0, y: 100 });
    expect(south.x).toBeCloseTo(-100 * ISO_COS30, 12);
    expect(south.y).toBeCloseTo(100 * ISO_SIN30, 12);
    const lifted = projectPoint({ x: 40, y: 40, z: 25 });
    expect(lifted.x).toBeCloseTo(0, 12);
    expect(lifted.y).toBeCloseTo(15, 12);
  });

  it('inverts the ground plane projection', () => {
    for (const point of [
      { x: 0, y: 0 },
      { x: 420, y: 180 },
      { x: -36.5, y: 91.25 },
    ]) {
      const screen = projectPoint(point);
      const roundTrip = unprojectGround(screen);
      expect(roundTrip.x).toBeCloseTo(point.x, 6);
      expect(roundTrip.y).toBeCloseTo(point.y, 6);
    }
  });

  it('projects a rectangular footprint to a centred rhombus with axis-aligned diagonals', () => {
    const scene = buildIsoScene(layout, { labels });
    const station = scene.stations.depot!;
    const [top, right, bottom, left] = station.footprint as [
      IsoPoint,
      IsoPoint,
      IsoPoint,
      IsoPoint,
    ];

    expect((top.x + bottom.x) / 2).toBeCloseTo(station.center.x, 6);
    expect((top.y + bottom.y) / 2).toBeCloseTo(station.center.y, 6);
    expect((left.x + right.x) / 2).toBeCloseTo(station.center.x, 6);
    expect((left.y + right.y) / 2).toBeCloseTo(station.center.y, 6);
    // Horizontal diagonal is wider than the vertical one — the isometric squash.
    expect(right.x - left.x).toBeGreaterThan(bottom.y - top.y);
  });

  it('projects cubic Bézier routes as the Bézier of projected control points', () => {
    const scene = buildIsoScene(layout, { labels });
    const viewport = scene.viewport;

    for (const route of Object.values(layout.routes)) {
      const projected = projectRoute(route, viewport);
      for (let step = 0; step <= 10; step += 1) {
        const t = step / 10;
        const worldPoint = cubicPoint(route, t);
        const expected = toScreen(worldPoint, viewport);
        const actual = cubicPoint(projected, t);
        expect(actual.x).toBeCloseTo(expected.x, 6);
        expect(actual.y).toBeCloseTo(expected.y, 6);
      }
    }
  });

  it('builds two parallel rails and sampled sleepers for every route', () => {
    const scene = buildIsoScene(layout, { labels });
    const firstPoint = (path: string): IsoPoint => {
      const match = /^M ([\d.-]+) ([\d.-]+)/.exec(path);
      return { x: Number(match?.[1] ?? Number.NaN), y: Number(match?.[2] ?? Number.NaN) };
    };

    for (const route of Object.values(scene.routes)) {
      expect(route.path).toMatch(/^M /);
      expect(route.rails[0]).not.toBe(route.rails[1]);
      expect(route.sleepers.match(/M /g)?.length ?? 0).toBeGreaterThan(2);

      const left = firstPoint(route.rails[0]);
      const right = firstPoint(route.rails[1]);
      expect(Number.isFinite(left.x)).toBe(true);
      expect(Number.isFinite(right.x)).toBe(true);
      // Each rail sits half a gauge away from the centreline on opposite sides.
      expect(Math.hypot(left.x - route.p0.x, left.y - route.p0.y)).toBeCloseTo(3.5, 1);
      expect(Math.hypot(right.x - route.p0.x, right.y - route.p0.y)).toBeCloseTo(3.5, 1);
      expect(Math.hypot(left.x - right.x, left.y - right.y)).toBeCloseTo(7, 1);
    }
  });

  it('fits projected bounds inside the frame with padding', () => {
    const bounds = { minX: -120, minY: -40, maxX: 640, maxY: 320 };
    const viewport = fitIsoViewport(bounds, { padding: 40, topMargin: 30, bottomMargin: 20 });

    expect(viewport.width).toBe(ISO_VIEWBOX_WIDTH);
    expect(viewport.height).toBe(ISO_VIEWBOX_HEIGHT);
    expect(viewport.scale).toBeGreaterThan(0);

    const corners = [
      { x: bounds.minX, y: bounds.minY },
      { x: bounds.maxX, y: bounds.minY },
      { x: bounds.minX, y: bounds.maxY },
      { x: bounds.maxX, y: bounds.maxY },
    ];
    let left = Number.POSITIVE_INFINITY;
    let right = Number.NEGATIVE_INFINITY;
    for (const corner of corners) {
      // `bounds` already lives in projected space, so apply the fit directly.
      const screen = {
        x: corner.x * viewport.scale + viewport.offsetX,
        y: corner.y * viewport.scale + viewport.offsetY,
      };
      left = Math.min(left, screen.x);
      right = Math.max(right, screen.x);
      expect(screen.x).toBeGreaterThanOrEqual(0);
      expect(screen.x).toBeLessThanOrEqual(ISO_VIEWBOX_WIDTH);
      expect(screen.y).toBeGreaterThanOrEqual(40 + 30 - 0.001);
      expect(screen.y).toBeLessThanOrEqual(ISO_VIEWBOX_HEIGHT - 40 - 20 + 0.001);
    }
    // Horizontally centred when the height is the limiting dimension.
    expect((left + right) / 2).toBeCloseTo(ISO_VIEWBOX_WIDTH / 2, 6);
  });

  it('detects points inside convex projected polygons', () => {
    const square = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
    ];
    expect(pointInPolygon({ x: 5, y: 5 }, square)).toBe(true);
    expect(pointInPolygon({ x: 15, y: 5 }, square)).toBe(false);
    expect(
      convexPolygonsOverlap(
        square,
        square.map((p) => ({ x: p.x + 20, y: p.y })),
      ),
    ).toBe(false);
    expect(
      convexPolygonsOverlap(
        square,
        square.map((p) => ({ x: p.x + 5, y: p.y })),
      ),
    ).toBe(true);
  });
});

describe('projected route geometry', () => {
  it('keeps recovery routes distinguishable from forward routes', () => {
    const scene = buildIsoScene(layout, { labels });
    const recovery = Object.values(scene.routes).filter((route) =>
      ['failure', 'retry', 'rejected', 'changes_requested'].includes(route.condition),
    );
    expect(recovery.length).toBeGreaterThan(0);
    for (const route of recovery) {
      expect(route.rails[0]).not.toBe('');
      expect(Number.isFinite(route.endAngle)).toBe(true);
    }
  });

  it('produces finite projected control points for every route', () => {
    const routes: RouteGeometry[] = Object.values(layout.routes);
    for (const route of routes) {
      const projected = projectRoute(route, {
        width: 900,
        height: 620,
        padding: 40,
        scale: 0.8,
        offsetX: 100,
        offsetY: 30,
      });
      for (const point of [projected.p0, projected.p1, projected.p2, projected.p3]) {
        expect(Number.isFinite(point.x)).toBe(true);
        expect(Number.isFinite(point.y)).toBe(true);
      }
    }
  });
});
