import type { WorkflowExecution } from '../../domain/execution';
import type { WorkflowNode } from '../../domain/workflow';
import { mixHex } from './color';
import { type IsoBox, type IsoPoint, type IsoStation, isoBox, toScreen } from './isometric';

/**
 * City vocabulary for the railroad renderer.
 *
 * Every workflow node becomes a district building with its own architecture.
 * Nothing here touches domain state: building kinds are static mapping, and the
 * only dynamic input is the number of completed executions (product tower).
 */

export type BuildingKind =
  | 'warehouse'
  | 'studio'
  | 'factory'
  | 'lab'
  | 'vault'
  | 'office'
  | 'civic'
  | 'logistics'
  | 'product';

export interface BuildingSpec {
  kind: BuildingKind;
  /** Human label used by the station card and docs. */
  name: string;
  accent: string;
  /** Reserved world height including roof gear; drives label placement. */
  height: number;
}

const KIND_BY_NODE: Record<string, BuildingKind> = {
  depot: 'warehouse',
  specification: 'studio',
  build: 'factory',
  tests: 'lab',
  security: 'vault',
  review: 'office',
  approval: 'civic',
  deploy: 'logistics',
  production: 'product',
};

const KIND_BY_TYPE: Record<WorkflowNode['type'], BuildingKind> = {
  queue: 'warehouse',
  automated: 'factory',
  human: 'civic',
  terminal: 'office',
};

export const PRODUCT_TOWER_MAX_FLOORS = 14;
export const PRODUCT_FLOOR_HEIGHT = 20;
export const PRODUCT_BASE_HEIGHT = 16;
export const PRODUCT_CRANE_HEIGHT = 26;

export function buildingKindFor(node: Pick<WorkflowNode, 'id' | 'type'>): BuildingKind {
  return KIND_BY_NODE[node.id] ?? KIND_BY_TYPE[node.type] ?? 'factory';
}

/** Plot footprint per architecture: bigger for industry, smaller for offices. */
const PLOT_SIZES: Record<BuildingKind, { halfWidth: number; halfDepth: number }> = {
  warehouse: { halfWidth: 46, halfDepth: 26 },
  studio: { halfWidth: 38, halfDepth: 22 },
  factory: { halfWidth: 48, halfDepth: 28 },
  lab: { halfWidth: 36, halfDepth: 22 },
  vault: { halfWidth: 40, halfDepth: 24 },
  office: { halfWidth: 34, halfDepth: 20 },
  civic: { halfWidth: 44, halfDepth: 24 },
  logistics: { halfWidth: 46, halfDepth: 26 },
  product: { halfWidth: 34, halfDepth: 22 },
};

export function plotFor(node: Pick<WorkflowNode, 'id' | 'type'>): {
  halfWidth: number;
  halfDepth: number;
} {
  return PLOT_SIZES[buildingKindFor(node)];
}

export function buildingSpec(kind: BuildingKind): BuildingSpec {
  switch (kind) {
    case 'warehouse':
      return { kind, name: 'Warehouse yard', accent: '#fbbf24', height: 36 };
    case 'studio':
      return { kind, name: 'Design studio', accent: '#a78bfa', height: 26 };
    case 'factory':
      return { kind, name: 'Factory', accent: '#22d3ee', height: 46 };
    case 'lab':
      return { kind, name: 'QA laboratory', accent: '#38bdf8', height: 34 };
    case 'vault':
      return { kind, name: 'Security vault', accent: '#fb7185', height: 46 };
    case 'office':
      return { kind, name: 'Review offices', accent: '#a78bfa', height: 52 };
    case 'civic':
      return { kind, name: 'Civic hall', accent: '#34d399', height: 42 };
    case 'logistics':
      return { kind, name: 'Logistics hub', accent: '#22d3ee', height: 42 };
    case 'product':
      return {
        kind,
        name: 'Product tower',
        accent: '#34d399',
        height:
          PRODUCT_BASE_HEIGHT +
          PRODUCT_TOWER_MAX_FLOORS * PRODUCT_FLOOR_HEIGHT +
          PRODUCT_CRANE_HEIGHT,
      };
  }
}

export function labelHeightFor(kind: BuildingKind, floors = 0): number {
  const spec = buildingSpec(kind);
  if (kind !== 'product') return spec.height;
  const built =
    PRODUCT_BASE_HEIGHT +
    Math.min(PRODUCT_TOWER_MAX_FLOORS, Math.max(0, floors)) * PRODUCT_FLOOR_HEIGHT;
  return Math.max(spec.height, built + PRODUCT_CRANE_HEIGHT);
}

/** Releases finished in this session; the product tower grows one floor per release. */
export function completedReleaseCount(executions: WorkflowExecution[]): number {
  return executions.filter((execution) => execution.status === 'completed').length;
}

export function productFloors(executions: WorkflowExecution[]): number {
  return Math.min(PRODUCT_TOWER_MAX_FLOORS, completedReleaseCount(executions));
}

/** A release is actively being built or deployed right now. */
export function productSiteActive(executions: WorkflowExecution[]): boolean {
  return executions.some(
    (execution) =>
      (execution.currentStageId === 'production' || execution.currentStageId === 'deploy') &&
      ['running', 'waiting', 'retrying', 'queued'].includes(execution.status),
  );
}

/**
 * Non-interactive city context: background blocks and the central plaza.
 * Hand-placed outside the district ring; tests assert they never sit on a rail.
 */
export interface FillerBlock {
  x: number;
  y: number;
  halfWidth: number;
  halfDepth: number;
  height: number;
}

export const CITY_FILLERS: FillerBlock[] = [
  { x: 54, y: 332, halfWidth: 20, halfDepth: 13, height: 16 },
  { x: 196, y: 596, halfWidth: 18, halfDepth: 12, height: 12 },
  { x: 352, y: 596, halfWidth: 22, halfDepth: 14, height: 20 },
  { x: 646, y: 596, halfWidth: 24, halfDepth: 15, height: 14 },
  { x: 878, y: 566, halfWidth: 20, halfDepth: 14, height: 18 },
  { x: 902, y: 210, halfWidth: 22, halfDepth: 15, height: 22 },
  { x: 760, y: 66, halfWidth: 24, halfDepth: 14, height: 16 },
  { x: 452, y: 62, halfWidth: 20, halfDepth: 13, height: 20 },
  { x: 60, y: 96, halfWidth: 18, halfDepth: 12, height: 14 },
];

export const CITY_PLAZA = {
  x: 452,
  y: 332,
  halfWidth: 30,
  halfDepth: 20,
  monumentHalfWidth: 3.2,
  monumentHeight: 26,
};

// ---------------------------------------------------------------------------
// Geometry helpers shared by the building components
// ---------------------------------------------------------------------------

export function poly(points: IsoPoint[]): string {
  return points.map((point) => `${point.x.toFixed(2)},${point.y.toFixed(2)}`).join(' ');
}

export function lerpPoint(a: IsoPoint, b: IsoPoint, t: number): IsoPoint {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

/** A box on this plot, in local offsets from the plot centre (rotated with it). */
export function plotBox(
  geometry: IsoStation,
  dx: number,
  dy: number,
  halfWidth: number,
  halfDepth: number,
  z0: number,
  z1: number,
): IsoBox {
  const cos = Math.cos(geometry.rotation);
  const sin = Math.sin(geometry.rotation);
  return isoBox(
    {
      x: geometry.world.x + dx * cos - dy * sin,
      y: geometry.world.y + dx * sin + dy * cos,
    },
    halfWidth,
    halfDepth,
    z0,
    z1,
    geometry.viewport,
    geometry.rotation,
  );
}

export interface FaceWindowOptions {
  rows?: number;
  columns?: number;
  /** Fraction of the cell filled by glass (0–1). */
  inset?: number;
  /** Screen-space lift of the first row above the face bottom, in px. */
  bottomInset?: number;
}

/**
 * Window quads on a face `[topLeft, topRight, bottomRight, bottomLeft]`.
 * Windows are parallelograms: the face's horizontal axis plus screen vertical.
 */
export function faceWindows(
  face: IsoPoint[],
  { rows = 2, columns = 3, inset = 0.26, bottomInset = 0.1 }: FaceWindowOptions = {},
): IsoPoint[][] {
  const [topLeft, topRight, bottomRight, bottomLeft] = face as [
    IsoPoint,
    IsoPoint,
    IsoPoint,
    IsoPoint,
  ];
  const panels: IsoPoint[][] = [];
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const u0 = (column + inset) / columns;
      const u1 = (column + 1 - inset) / columns;
      const v0 = bottomInset + (row + inset) / rows;
      const v1 = bottomInset + (row + 1 - inset) / rows;
      const at = (u: number, v: number): IsoPoint =>
        lerpPoint(lerpPoint(bottomLeft, bottomRight, u), lerpPoint(topLeft, topRight, u), v);
      panels.push([at(u0, v1), at(u1, v1), at(u1, v0), at(u0, v0)]);
    }
  }
  return panels;
}

/** A coloured panel (door, sign, opening) on a face; `v` runs bottom → top. */
export function facePanel(
  face: IsoPoint[],
  u0: number,
  u1: number,
  v0: number,
  v1: number,
): IsoPoint[] {
  const [topLeft, topRight, bottomRight, bottomLeft] = face as [
    IsoPoint,
    IsoPoint,
    IsoPoint,
    IsoPoint,
  ];
  const at = (u: number, v: number): IsoPoint =>
    lerpPoint(lerpPoint(bottomLeft, bottomRight, u), lerpPoint(topLeft, topRight, u), v);
  return [at(u0, v1), at(u1, v1), at(u1, v0), at(u0, v0)];
}

/** Height of the built silhouette (product tower grows with floors). */
export function actualTopHeight(kind: BuildingKind, floors = 0): number {
  if (kind !== 'product') return buildingSpec(kind).height;
  return (
    PRODUCT_BASE_HEIGHT +
    Math.min(PRODUCT_TOWER_MAX_FLOORS, Math.max(0, floors)) * PRODUCT_FLOOR_HEIGHT
  );
}

/** Deterministic window lighting so activity never flickers between frames. */
export function litWindowMask(key: string, count: number, ratio: number): boolean[] {
  let hash = 2166136261;
  for (let index = 0; index < key.length; index += 1) {
    hash = (hash ^ key.charCodeAt(index)) * 16777619;
  }
  const active = Math.round(Math.max(0, Math.min(1, ratio)) * count);
  const masks = Array.from({ length: count }, () => {
    hash = (hash * 1664525 + 1013904223) >>> 0;
    return hash % 1000;
  });
  const threshold = [...masks].sort((a, b) => a - b)[active - 1] ?? -1;
  return masks.map((value) => (active > 0 ? value <= threshold : false));
}

export function boxTone(
  accent: string,
  tone = 0.16,
): {
  top: string;
  left: string;
  right: string;
  edge: string;
} {
  const base = mixHex('#1a2c44', accent, tone);
  return {
    top: mixHex(base, '#ffffff', 0.11),
    left: mixHex(base, '#000000', 0.26),
    right: mixHex(base, '#000000', 0.46),
    edge: mixHex('#0b1524', accent, 0.36),
  };
}

export function screenPoint(geometry: IsoStation, dx: number, dy: number, z: number): IsoPoint {
  const cos = Math.cos(geometry.rotation);
  const sin = Math.sin(geometry.rotation);
  return toScreen(
    {
      x: geometry.world.x + dx * cos - dy * sin,
      y: geometry.world.y + dx * sin + dy * cos,
      z,
    },
    geometry.viewport,
  );
}
