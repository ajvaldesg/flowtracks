import type { WorkflowDefinition, WorkflowRoute } from '../../domain/workflow';

export interface Point {
  x: number;
  y: number;
}

export interface StationLayout {
  nodeId: string;
  x: number;
  y: number;
}

export interface RouteGeometry {
  routeId: string;
  from: string;
  to: string;
  condition: WorkflowRoute['condition'];
  path: string;
  p0: Point;
  p1: Point;
  p2: Point;
  p3: Point;
}

export interface RailroadLayout {
  width: number;
  height: number;
  stations: Record<string, StationLayout>;
  routes: Record<string, RouteGeometry>;
}

export const MAP_WIDTH = 900;
export const MAP_HEIGHT = 540;
export const STATION_WIDTH = 132;
export const STATION_HEIGHT = 78;
/** Ground footprint (world units) used by the isometric station block. */
export const STATION_FOOTPRINT_HALF_WIDTH = 44;
export const STATION_FOOTPRINT_HALF_DEPTH = 24;

const DEFAULT_POSITIONS: Record<string, Point> = {
  depot: { x: 82, y: 150 },
  specification: { x: 260, y: 150 },
  build: { x: 438, y: 150 },
  tests: { x: 616, y: 150 },
  security: { x: 794, y: 150 },
  review: { x: 794, y: 420 },
  approval: { x: 616, y: 420 },
  deploy: { x: 438, y: 420 },
  production: { x: 260, y: 420 },
};

function hashOffset(routeId: string): number {
  let hash = 0;
  for (let index = 0; index < routeId.length; index += 1) {
    hash = (hash * 31 + routeId.charCodeAt(index)) >>> 0;
  }
  return 55 + (hash % 3) * 22;
}

function stationPositions(workflow: WorkflowDefinition): Record<string, StationLayout> {
  const known = workflow.nodes.every((node) => DEFAULT_POSITIONS[node.id]);
  if (known) {
    return Object.fromEntries(
      workflow.nodes.map((node) => [node.id, { nodeId: node.id, ...DEFAULT_POSITIONS[node.id]! }]),
    );
  }

  // Generic serpentine layout so any validated workflow can be rendered.
  const columns = Math.min(5, workflow.nodes.length);
  const positions: Record<string, StationLayout> = {};
  workflow.nodes.forEach((node, index) => {
    const row = Math.floor(index / columns);
    const column = index % columns;
    const reversed = row % 2 === 1;
    const effectiveColumn = reversed ? columns - 1 - column : column;
    positions[node.id] = {
      nodeId: node.id,
      x: 100 + effectiveColumn * 200,
      y: 150 + row * 240,
    };
  });
  return positions;
}

function boundaryPoint(from: Point, to: Point): Point {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy) || 1;
  const ux = dx / length;
  const uy = dy / length;
  const halfWidth = STATION_FOOTPRINT_HALF_WIDTH + 4;
  const halfHeight = STATION_FOOTPRINT_HALF_DEPTH + 4;
  const tx = Math.abs(ux) > 1e-6 ? halfWidth / Math.abs(ux) : Number.POSITIVE_INFINITY;
  const ty = Math.abs(uy) > 1e-6 ? halfHeight / Math.abs(uy) : Number.POSITIVE_INFINITY;
  const distance = Math.min(tx, ty) + 4;
  return { x: from.x + ux * distance, y: from.y + uy * distance };
}

function routeGeometry(
  route: WorkflowRoute,
  stations: Record<string, StationLayout>,
): RouteGeometry {
  const a = stations[route.from]!;
  const b = stations[route.to]!;

  if (route.from === route.to) {
    const { x, y } = a;
    const direction = -1;
    const p0 = { x: x + STATION_WIDTH / 2 - 8, y };
    const p1 = { x: x + 118, y: y + direction * 88 };
    const p2 = { x: x - 118, y: y + direction * 88 };
    const p3 = { x: x - STATION_WIDTH / 2 + 8, y };
    return {
      routeId: route.id,
      from: route.from,
      to: route.to,
      condition: route.condition,
      path: `M ${p0.x} ${p0.y} C ${p1.x} ${p1.y}, ${p2.x} ${p2.y}, ${p3.x} ${p3.y}`,
      p0,
      p1,
      p2,
      p3,
    };
  }

  const p0 = boundaryPoint(a, b);
  const p3 = boundaryPoint(b, a);
  const dx = p3.x - p0.x;
  const dy = p3.y - p0.y;
  const length = Math.hypot(dx, dy) || 1;
  const ux = dx / length;
  const uy = dy / length;
  const isRecovery = ['failure', 'retry', 'rejected', 'changes_requested'].includes(
    route.condition,
  );

  // Same-row recovery tracks use a clean U below (or above) the stations instead
  // of a tight loop that would cross the station buildings.
  if (isRecovery && Math.abs(dy) < 1) {
    const direction = Math.sign(b.x - a.x) || 1;
    const depth = hashOffset(route.id) + 20;
    const start = { x: a.x + direction * 20, y: a.y + STATION_HEIGHT / 2 };
    const end = { x: b.x - direction * 20, y: b.y + STATION_HEIGHT / 2 };
    const controlA = { x: start.x + direction * 12, y: start.y + depth };
    const controlB = { x: end.x - direction * 12, y: end.y + depth };
    return {
      routeId: route.id,
      from: route.from,
      to: route.to,
      condition: route.condition,
      path: `M ${start.x} ${start.y} C ${controlA.x} ${controlA.y}, ${controlB.x} ${controlB.y}, ${end.x} ${end.y}`,
      p0: start,
      p1: controlA,
      p2: controlB,
      p3: end,
    };
  }

  const nx = -uy;
  const ny = ux;
  let curve = 0;
  if (isRecovery) {
    // Route diagonal recovery tracks toward the middle of the map.
    const towardCenter = a.y < MAP_HEIGHT / 2 ? 1 : -1;
    const sign = Math.sign(ny * towardCenter) || 1;
    const base = hashOffset(route.id) * 0.62;
    curve = base * sign;
  }

  const p1 = {
    x: p0.x + ux * length * 0.4 + nx * curve,
    y: p0.y + uy * length * 0.4 + ny * curve,
  };
  const p2 = {
    x: p3.x - ux * length * 0.4 + nx * curve,
    y: p3.y - uy * length * 0.4 + ny * curve,
  };

  return {
    routeId: route.id,
    from: route.from,
    to: route.to,
    condition: route.condition,
    path: `M ${p0.x} ${p0.y} C ${p1.x} ${p1.y}, ${p2.x} ${p2.y}, ${p3.x} ${p3.y}`,
    p0,
    p1,
    p2,
    p3,
  };
}

export function buildRailroadLayout(workflow: WorkflowDefinition): RailroadLayout {
  const stations = stationPositions(workflow);
  const routes: Record<string, RouteGeometry> = {};
  for (const route of workflow.routes) {
    if (!stations[route.from] || !stations[route.to]) continue;
    routes[route.id] = routeGeometry(route, stations);
  }
  const maxStationY = Math.max(...Object.values(stations).map((station) => station.y));
  return {
    width: MAP_WIDTH,
    height: Math.max(MAP_HEIGHT, maxStationY + 120),
    stations,
    routes,
  };
}

export function cubicPoint(route: RouteGeometry, t: number): Point {
  const clamped = Math.min(1, Math.max(0, t));
  const mt = 1 - clamped;
  const a = mt * mt * mt;
  const b = 3 * mt * mt * clamped;
  const c = 3 * mt * clamped * clamped;
  const d = clamped * clamped * clamped;
  return {
    x: a * route.p0.x + b * route.p1.x + c * route.p2.x + d * route.p3.x,
    y: a * route.p0.y + b * route.p1.y + c * route.p2.y + d * route.p3.y,
  };
}

export function cubicAngle(route: RouteGeometry, t: number): number {
  const clamped = Math.min(1, Math.max(0, t));
  const mt = 1 - clamped;
  const dx =
    3 * mt * mt * (route.p1.x - route.p0.x) +
    6 * mt * clamped * (route.p2.x - route.p1.x) +
    3 * clamped * clamped * (route.p3.x - route.p2.x);
  const dy =
    3 * mt * mt * (route.p1.y - route.p0.y) +
    6 * mt * clamped * (route.p2.y - route.p1.y) +
    3 * clamped * clamped * (route.p3.y - route.p2.y);
  return (Math.atan2(dy, dx) * 180) / Math.PI;
}
