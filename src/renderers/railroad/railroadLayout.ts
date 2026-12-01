import type { WorkflowDefinition, WorkflowRoute } from '../../domain/workflow';

export interface Point {
  x: number;
  y: number;
}

/** Per-district plot in world units. Rotation is counter-clockwise radians. */
export interface StationPlot {
  halfWidth: number;
  halfDepth: number;
  rotation?: number;
}

export interface StationLayout {
  nodeId: string;
  x: number;
  y: number;
  halfWidth: number;
  halfDepth: number;
  rotation: number;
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
/** Default ground footprint (world units) when a plot is not supplied. */
export const STATION_FOOTPRINT_HALF_WIDTH = 44;
export const STATION_FOOTPRINT_HALF_DEPTH = 24;

const DEG = Math.PI / 180;

/**
 * Organic S-shaped district plan. Irregular spacing and varied depth keep the
 * city from reading as a rectangle; every position is hand-placed in world
 * coordinates and the isometric fit handles the frame.
 */
const DEFAULT_POSITIONS: Record<string, Point> = {
  depot: { x: 108, y: 214 },
  specification: { x: 300, y: 148 },
  build: { x: 472, y: 232 },
  tests: { x: 642, y: 168 },
  security: { x: 806, y: 292 },
  review: { x: 758, y: 452 },
  approval: { x: 588, y: 422 },
  deploy: { x: 418, y: 502 },
  production: { x: 228, y: 428 },
};

/** Rotations make neighbouring buildings face the rails instead of a grid. */
const DEFAULT_ROTATIONS: Record<string, number> = {
  depot: -4 * DEG,
  specification: 9 * DEG,
  build: -7 * DEG,
  tests: 5 * DEG,
  security: -11 * DEG,
  review: 10 * DEG,
  approval: -6 * DEG,
  deploy: 6 * DEG,
  production: 3 * DEG,
};

function hashOffset(routeId: string): number {
  let hash = 0;
  for (let index = 0; index < routeId.length; index += 1) {
    hash = (hash * 31 + routeId.charCodeAt(index)) >>> 0;
  }
  return 55 + (hash % 3) * 22;
}

function hashSign(routeId: string): number {
  let hash = 0;
  for (let index = 0; index < routeId.length; index += 1) {
    hash = (hash * 31 + routeId.charCodeAt(index)) >>> 0;
  }
  return hash % 2 === 0 ? -1 : 1;
}

function stationPositions(
  workflow: WorkflowDefinition,
  plots?: Record<string, StationPlot>,
): Record<string, StationLayout> {
  const known = workflow.nodes.every((node) => DEFAULT_POSITIONS[node.id]);
  if (known) {
    return Object.fromEntries(
      workflow.nodes.map((node) => {
        const plot = plots?.[node.id];
        return [
          node.id,
          {
            nodeId: node.id,
            ...DEFAULT_POSITIONS[node.id]!,
            halfWidth: plot?.halfWidth ?? STATION_FOOTPRINT_HALF_WIDTH,
            halfDepth: plot?.halfDepth ?? STATION_FOOTPRINT_HALF_DEPTH,
            rotation: plot?.rotation ?? (DEFAULT_ROTATIONS[node.id] ?? 0),
          },
        ];
      }),
    );
  }

  // Generic serpentine plan so any validated workflow can be rendered.
  const columns = Math.min(5, workflow.nodes.length);
  const positions: Record<string, StationLayout> = {};
  workflow.nodes.forEach((node, index) => {
    const row = Math.floor(index / columns);
    const column = index % columns;
    const reversed = row % 2 === 1;
    const effectiveColumn = reversed ? columns - 1 - column : column;
    const plot = plots?.[node.id];
    positions[node.id] = {
      nodeId: node.id,
      x: 100 + effectiveColumn * 200,
      y: 150 + row * 240,
      halfWidth: plot?.halfWidth ?? STATION_FOOTPRINT_HALF_WIDTH,
      halfDepth: plot?.halfDepth ?? STATION_FOOTPRINT_HALF_DEPTH,
      rotation: plot?.rotation ?? 0,
    };
  });
  return positions;
}

/** Distance from the plot centre to its rotated boundary along a direction. */
function boundaryDistance(station: StationLayout, ux: number, uy: number): number {
  const cos = Math.cos(station.rotation);
  const sin = Math.sin(station.rotation);
  // Direction in the plot's local frame.
  const localX = ux * cos + uy * sin;
  const localY = -ux * sin + uy * cos;
  const tx =
    Math.abs(localX) > 1e-6 ? station.halfWidth / Math.abs(localX) : Number.POSITIVE_INFINITY;
  const ty =
    Math.abs(localY) > 1e-6 ? station.halfDepth / Math.abs(localY) : Number.POSITIVE_INFINITY;
  // Clearance keeps the ballast bed outside the plot plinth.
  return Math.min(tx, ty) + 12;
}

function boundaryPoint(from: StationLayout, to: Point): Point {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy) || 1;
  const ux = dx / length;
  const uy = dy / length;
  const distance = boundaryDistance(from, ux, uy);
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
    const reach = a.halfWidth + 58;
    const p0 = { x: x + a.halfWidth - 8, y };
    const p1 = { x: x + reach, y: y + direction * 84 };
    const p2 = { x: x - reach, y: y + direction * 84 };
    const p3 = { x: x - a.halfWidth + 8, y };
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
  const nx = -uy;
  const ny = ux;

  // Same-row recovery tracks use a clean U below the plots.
  if (isRecovery && Math.abs(dy) < 1) {
    const direction = Math.sign(b.x - a.x) || 1;
    const depth = hashOffset(route.id) + 20;
    const start = { x: a.x + direction * 20, y: a.y + a.halfDepth };
    const end = { x: b.x - direction * 20, y: b.y + b.halfDepth };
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

  let curve: number;
  if (isRecovery) {
    // Recovery tracks bow strongly toward the middle of the map.
    const towardCenter = a.y < MAP_HEIGHT / 2 ? 1 : -1;
    const sign = Math.sign(ny * towardCenter) || 1;
    curve = hashOffset(route.id) * 0.62 * sign;
  } else {
    // Gentle lateral bow so every connection reads as a curved rail, not a chord.
    const bow = 12 + (hashOffset(route.id) % 3) * 7;
    curve = bow * hashSign(route.id);
  }

  const p1 = {
    x: p0.x + ux * length * 0.36 + nx * curve,
    y: p0.y + uy * length * 0.36 + ny * curve,
  };
  const p2 = {
    x: p3.x - ux * length * 0.36 + nx * curve,
    y: p3.y - uy * length * 0.36 + ny * curve,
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

export function buildRailroadLayout(
  workflow: WorkflowDefinition,
  plots?: Record<string, StationPlot>,
): RailroadLayout {
  const stations = stationPositions(workflow, plots);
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
