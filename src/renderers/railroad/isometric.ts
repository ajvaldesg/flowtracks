import type { RailroadLayout, RouteGeometry, StationLayout } from './railroadLayout';
import { STATION_FOOTPRINT_HALF_DEPTH, STATION_FOOTPRINT_HALF_WIDTH } from './railroadLayout';

/**
 * Isometric (2.5D) projection for the railroad renderer.
 *
 * World coordinates stay untouched in `railroadLayout.ts` (the layout test keeps
 * asserting that tracks never cross station boxes in plan view). This module owns
 * the only place where world → screen happens:
 *
 *   screenX = (x - y) * cos30
 *   screenY = (x + y) * sin30 - z
 *
 * The projection is affine, so a cubic Bézier in world space projects to the
 * cubic Bézier of the projected control points — trains can interpolate directly
 * in screen space without resampling error.
 */

export interface IsoPoint {
  x: number;
  y: number;
}

export interface WorldPoint {
  x: number;
  y: number;
  z?: number;
}

export interface IsoBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export const ISO_COS30 = Math.cos(Math.PI / 6);
export const ISO_SIN30 = Math.sin(Math.PI / 6);

/** Target map frame. Padding leaves room for floating station labels. */
export const ISO_VIEWBOX_WIDTH = 900;
export const ISO_VIEWBOX_HEIGHT = 620;
export const ISO_PADDING = 40;

/** Extrusion height of a station block, in world units (~24 px at fit scale). */
export const ISO_BLOCK_HEIGHT = 29;
/** Ground footprint of a station, in world units (smaller than its label card). */
export const ISO_FOOTPRINT_HALF_WIDTH = STATION_FOOTPRINT_HALF_WIDTH;
export const ISO_FOOTPRINT_HALF_DEPTH = STATION_FOOTPRINT_HALF_DEPTH;

/** Yard (dock) platform below a station. */
export const ISO_YARD_HALF_WIDTH = 42;
export const ISO_YARD_HALF_DEPTH = 15;
/** Screen-space offset that moves the yard straight "in front" of the station. */
export const ISO_YARD_OFFSET = 56;

export const ISO_LABEL_FONT_SIZE = 10.5;
export const ISO_LABEL_HEIGHT = 22;
export const ISO_LABEL_GAP = 22;
export const ISO_ANTENNA_HEIGHT = 8;

const TRACK_SAMPLES = 64;
const TRACK_RAIL_GAP = 7;
const SLEEPER_SPACING = 6.5;
const SLEEPER_HALF = 5.5;

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Project one world point (z is height above the ground plane) to screen space. */
export function projectPoint(point: WorldPoint): IsoPoint {
  return {
    x: (point.x - point.y) * ISO_COS30,
    y: (point.x + point.y) * ISO_SIN30 - (point.z ?? 0),
  };
}

/**
 * Inverse of `projectPoint` on the ground plane (z = 0). Used by tests and by
 * pointer maths; the z axis is intentionally not recoverable from screen space.
 */
export function unprojectGround(point: IsoPoint): WorldPoint {
  const diff = point.x / ISO_COS30;
  const sum = point.y / ISO_SIN30;
  return { x: (sum + diff) / 2, y: (sum - diff) / 2, z: 0 };
}

export function boundsOfPoints(points: IsoPoint[]): IsoBounds {
  if (points.length === 0) return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const point of points) {
    if (point.x < minX) minX = point.x;
    if (point.y < minY) minY = point.y;
    if (point.x > maxX) maxX = point.x;
    if (point.y > maxY) maxY = point.y;
  }
  return { minX, minY, maxX, maxY };
}

export interface IsoViewport {
  width: number;
  height: number;
  padding: number;
  scale: number;
  offsetX: number;
  offsetY: number;
}

export interface IsoViewportOptions {
  width?: number;
  height?: number;
  padding?: number;
  /** Reserved screen space for floating labels above the highest block. */
  topMargin?: number;
  /** Reserved screen space for dock platforms and docked trains. */
  bottomMargin?: number;
  /** Never zoom beyond 1:1; small maps stay crisp instead of turning into posters. */
  maxScale?: number;
  minScale?: number;
}

/** Fit a projected bounding box into the map frame with uniform padding. */
export function fitIsoViewport(bounds: IsoBounds, options: IsoViewportOptions = {}): IsoViewport {
  const width = options.width ?? ISO_VIEWBOX_WIDTH;
  const height = options.height ?? ISO_VIEWBOX_HEIGHT;
  const padding = options.padding ?? ISO_PADDING;
  const topMargin = options.topMargin ?? 0;
  const bottomMargin = options.bottomMargin ?? 0;
  const maxScale = options.maxScale ?? 1;
  const minScale = options.minScale ?? 0.2;

  const contentWidth = Math.max(1, bounds.maxX - bounds.minX);
  const contentHeight = Math.max(1, bounds.maxY - bounds.minY);
  const availableWidth = width - padding * 2;
  const availableHeight = height - padding * 2 - topMargin - bottomMargin;
  const scale = Math.min(
    maxScale,
    Math.max(minScale, Math.min(availableWidth / contentWidth, availableHeight / contentHeight)),
  );

  return {
    width,
    height,
    padding,
    scale,
    offsetX: (width - contentWidth * scale) / 2 - bounds.minX * scale,
    offsetY:
      padding + topMargin + (availableHeight - contentHeight * scale) / 2 - bounds.minY * scale,
  };
}

/** Project and place a world point inside the fitted map frame. */
export function toScreen(point: WorldPoint, viewport: IsoViewport): IsoPoint {
  const projected = projectPoint(point);
  return {
    x: projected.x * viewport.scale + viewport.offsetX,
    y: projected.y * viewport.scale + viewport.offsetY,
  };
}

export function isoRectCorners(
  center: { x: number; y: number },
  halfWidth: number,
  halfDepth: number,
): IsoPoint[] {
  return [
    { x: center.x - halfWidth, y: center.y - halfDepth },
    { x: center.x + halfWidth, y: center.y - halfDepth },
    { x: center.x + halfWidth, y: center.y + halfDepth },
    { x: center.x - halfWidth, y: center.y + halfDepth },
  ];
}

/** Ground footprint of a station as a projected (optionally rotated) rhombus. */
export function projectedFootprint(
  station: Pick<StationLayout, 'x' | 'y'>,
  viewport: IsoViewport,
  halfWidth = ISO_FOOTPRINT_HALF_WIDTH,
  halfDepth = ISO_FOOTPRINT_HALF_DEPTH,
  rotation = 0,
): IsoPoint[] {
  return isoBox(station, halfWidth, halfDepth, 0, 0, viewport, rotation).base;
}

export interface IsoFace {
  /** Top-left, top-right, bottom-right, bottom-left on screen. */
  quad: IsoPoint[];
  /** Outward normal in world space. */
  normal: IsoPoint;
}

export interface IsoBox {
  /** Ground corners (z0), in world-corner order (top, right, bottom, left). */
  base: IsoPoint[];
  /** Roof corners (z1) in the same order. */
  top: IsoPoint[];
  /** Visible side faces sorted screen-left → screen-right. */
  faces: IsoFace[];
  /** Screen-left visible face (alias of faces[0]). */
  leftFace: IsoPoint[];
  /** Screen-right visible face (alias of faces[1], or faces[0] for degenerate). */
  rightFace: IsoPoint[];
}

/**
 * Project a box (building volume) between two heights, optionally rotated in
 * the ground plane so districts can face the rails instead of a grid.
 */
export function isoBox(
  center: { x: number; y: number },
  halfWidth: number,
  halfDepth: number,
  z0: number,
  z1: number,
  viewport: IsoViewport,
  rotation = 0,
): IsoBox {
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  const corners = isoRectCorners(center, halfWidth, halfDepth).map((corner) => ({
    x: center.x + (corner.x - center.x) * cos - (corner.y - center.y) * sin,
    y: center.y + (corner.x - center.x) * sin + (corner.y - center.y) * cos,
  }));
  const base = corners.map((corner) => toScreen({ ...corner, z: z0 }, viewport));
  const top = corners.map((corner) => toScreen({ ...corner, z: z1 }, viewport));

  const visible: IsoFace[] = [];
  for (let index = 0; index < 4; index += 1) {
    const a = corners[index]!;
    const b = corners[(index + 1) % 4]!;
    const nx = b.y - a.y;
    const ny = -(b.x - a.x);
    // Screen-down component of the outward normal decides visibility.
    if (nx + ny > 1e-6) {
      visible.push({
        quad: [top[index]!, top[(index + 1) % 4]!, base[(index + 1) % 4]!, base[index]!],
        normal: { x: nx, y: ny },
      });
    }
  }
  visible.sort(
    (first, second) =>
      first.normal.x - first.normal.y - (second.normal.x - second.normal.y),
  );
  if (visible.length === 1) visible.push(visible[0]!);

  return {
    base,
    top,
    faces: visible,
    leftFace: visible[0]!.quad,
    rightFace: visible[1]!.quad,
  };
}

export interface IsoRoute {
  routeId: string;
  from: string;
  to: string;
  condition: RouteGeometry['condition'];
  p0: IsoPoint;
  p1: IsoPoint;
  p2: IsoPoint;
  p3: IsoPoint;
  /** Projected centreline, usable for the active-route highlight. */
  path: string;
  rails: [string, string];
  sleepers: string;
  samples: IsoPoint[];
  endAngle: number;
}

/** Project the four control points of a world cubic Bézier. */
export function projectRoute(route: RouteGeometry, viewport: IsoViewport): IsoRoute {
  const p0 = toScreen(route.p0, viewport);
  const p1 = toScreen(route.p1, viewport);
  const p2 = toScreen(route.p2, viewport);
  const p3 = toScreen(route.p3, viewport);
  const projected: RouteGeometry = {
    ...route,
    p0,
    p1,
    p2,
    p3,
    path: `M ${round(p0.x)} ${round(p0.y)} C ${round(p1.x)} ${round(p1.y)}, ${round(p2.x)} ${round(p2.y)}, ${round(p3.x)} ${round(p3.y)}`,
  };

  const samples: IsoPoint[] = [];
  for (let step = 0; step <= TRACK_SAMPLES; step += 1) {
    samples.push(cubicPoint(projected, step / TRACK_SAMPLES));
  }

  const left: IsoPoint[] = [];
  const right: IsoPoint[] = [];
  const sleeperSegments: string[] = [];
  let travelled = 0;
  let nextSleeper = SLEEPER_SPACING / 2;

  for (let index = 0; index < samples.length; index += 1) {
    const current = samples[index]!;
    const previous = samples[Math.max(0, index - 1)]!;
    const next = samples[Math.min(samples.length - 1, index + 1)]!;
    const tangentX = next.x - previous.x;
    const tangentY = next.y - previous.y;
    const length = Math.hypot(tangentX, tangentY) || 1;
    const nx = -tangentY / length;
    const ny = tangentX / length;

    left.push({
      x: current.x + nx * (TRACK_RAIL_GAP / 2),
      y: current.y + ny * (TRACK_RAIL_GAP / 2),
    });
    right.push({
      x: current.x - nx * (TRACK_RAIL_GAP / 2),
      y: current.y - ny * (TRACK_RAIL_GAP / 2),
    });

    if (index > 0) {
      travelled += Math.hypot(current.x - previous.x, current.y - previous.y);
    }
    if (travelled >= nextSleeper && index > 0 && index < samples.length - 1) {
      nextSleeper += SLEEPER_SPACING;
      sleeperSegments.push(
        `M ${round(current.x + nx * SLEEPER_HALF)} ${round(current.y + ny * SLEEPER_HALF)} L ${round(
          current.x - nx * SLEEPER_HALF,
        )} ${round(current.y - ny * SLEEPER_HALF)}`,
      );
    }
  }

  const endTangent = {
    x: p3.x - p2.x,
    y: p3.y - p2.y,
  };

  return {
    routeId: route.routeId,
    from: route.from,
    to: route.to,
    condition: route.condition,
    p0,
    p1,
    p2,
    p3,
    path: `M ${round(p0.x)} ${round(p0.y)} C ${round(p1.x)} ${round(p1.y)}, ${round(p2.x)} ${round(p2.y)}, ${round(p3.x)} ${round(p3.y)}`,
    rails: [polylinePath(left), polylinePath(right)],
    sleepers: sleeperSegments.join(' '),
    samples,
    endAngle: (Math.atan2(endTangent.y, endTangent.x) * 180) / Math.PI,
  };
}

function polylinePath(points: IsoPoint[]): string {
  return points
    .map((point, index) => `${index === 0 ? 'M' : 'L'} ${round(point.x)} ${round(point.y)}`)
    .join(' ');
}

// Local import-free copy of the Bézier evaluator keeps this module independent of
// layout internals; the renderer still uses `cubicPoint` from railroadLayout.
function cubicPoint(route: Pick<RouteGeometry, 'p0' | 'p1' | 'p2' | 'p3'>, t: number): IsoPoint {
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

/** Approximate label card width so tests can assert it clears neighbouring blocks. */
export function stationLabelText(label: string): string {
  return label.length > 16 ? `${label.slice(0, 15)}…` : label;
}

export function stationLabelWidth(label: string): number {
  const textWidth = stationLabelText(label).length * 6.3;
  return Math.min(118, Math.max(56, Math.round(textWidth) + 28));
}

export interface IsoPlate {
  x: number;
  y: number;
  width: number;
  height: number;
  /** Point on the building the plate's leader attaches to. */
  anchor: IsoPoint;
}

export interface IsoYard {
  polygon: IsoPoint[];
  /** Axis-aligned bounds of the platform polygon (for label collision checks). */
  polygonBox: { x: number; y: number; width: number; height: number };
  center: IsoPoint;
  columnGap: number;
  rowGap: number;
}

export interface IsoStation {
  nodeId: string;
  world: { x: number; y: number };
  viewport: IsoViewport;
  /** Plot half extents and rotation (world units / radians). */
  halfWidth: number;
  halfDepth: number;
  rotation: number;
  center: IsoPoint;
  /** Extrusion in screen pixels (already scaled). */
  height: number;
  footprint: IsoPoint[];
  topFace: IsoPoint[];
  leftFace: IsoPoint[];
  rightFace: IsoPoint[];
  baseRx: number;
  baseRy: number;
  topCenter: IsoPoint;
  labelBox: { x: number; y: number; width: number; height: number };
  /** Anchored landmark plate (product tower), placed by the collision pass. */
  plate?: IsoPlate;
  antenna: { from: IsoPoint; to: IsoPoint };
  yard: IsoYard;
}

function boxesOverlap(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
  gap = 2,
): boolean {
  return (
    a.x < b.x + b.width + gap &&
    a.x + a.width + gap > b.x &&
    a.y < b.y + b.height + gap &&
    a.y + a.height + gap > b.y
  );
}

function labelQuad(box: { x: number; y: number; width: number; height: number }): IsoPoint[] {
  return [
    { x: box.x, y: box.y },
    { x: box.x + box.width, y: box.y },
    { x: box.x + box.width, y: box.y + box.height },
    { x: box.x, y: box.y + box.height },
  ];
}

function rectOverlapsPolygon(
  rect: { x: number; y: number; width: number; height: number },
  polygon: IsoPoint[],
): boolean {
  return convexPolygonsOverlap(labelQuad(rect), polygon, 0);
}

/**
 * Place anchored plates (landmark signage) first: they hug the building base,
 * so candidates are tried around the front-left corner and must clear every
 * footprint, yard and previously placed plate.
 */
export function placeStationPlates(
  stations: IsoStation[],
  viewport: IsoViewport,
  specs: Record<string, { width: number; height: number }>,
): IsoPlate[] {
  const placed: IsoPlate[] = [];
  for (const station of stations) {
    const spec = specs[station.nodeId];
    if (!spec) continue;
    const anchor = toScreen(
      { x: station.world.x - station.halfWidth * 0.7, y: station.world.y + station.halfDepth, z: 0 },
      viewport,
    );
    // Right edge of the plate sits 8 u left of the building silhouette.
    const leftEdge = Math.min(...station.footprint.map((point) => point.x)) - 14;
    const offsets = [
      { dx: -spec.width, dy: anchor.y - 9 },
      { dx: -spec.width, dy: anchor.y + 5 },
      { dx: -spec.width * 0.5, dy: anchor.y + 18 },
      { dx: 8 - spec.width, dy: anchor.y + 8 },
      { dx: -spec.width / 2, dy: anchor.y + 26 },
    ];
    const fits = (x: number, y: number): boolean => {
      if (x < 5 || y < 5) return false;
      if (x + spec.width > viewport.width - 5) return false;
      if (y + spec.height > viewport.height - 5) return false;
      const rect = { x, y, width: spec.width, height: spec.height };
      if (placed.some((other) => boxesOverlap(rect, other, 3))) return false;
      for (const other of stations) {
        // Its own building anchors the plate; only foreign plots block it.
        if (other.nodeId === station.nodeId) continue;
        if (boxesOverlap(rect, other.yard.polygonBox)) return false;
        if (rectOverlapsPolygon(rect, other.footprint)) return false;
      }
      return true;
    };
    const candidate =
      offsets
        .map((offset) => ({ x: leftEdge + offset.dx, y: offset.dy }))
        .find((point) => fits(point.x, point.y)) ?? { x: leftEdge - spec.width / 2, y: anchor.y + 24 };
    const plate: IsoPlate = {
      ...candidate,
      width: spec.width,
      height: spec.height,
      anchor,
    };
    station.plate = plate;
    placed.push(plate);
  }
  return placed;
}

/**
 * Deterministic label placement pass: keeps every sign inside the frame and
 * clear of other signs, foreign footprints and dock yards. Candidates are tried
 * nearest-first so cards stay attached to their building.
 */
export function placeStationLabels(stations: IsoStation[], viewport: IsoViewport): void {
  const placed: { x: number; y: number; width: number; height: number }[] = [];
  const ordered = [...stations].sort((a, b) => a.center.y - b.center.y);

  for (const station of ordered) {
    const base = station.labelBox;
    const offsets = [0, -30, 30, -56, 56, -84, 84, -112, 112].flatMap((dx) =>
      [0, -18, -34, -50, 18, 34, 50].map((dy) => ({ dx, dy })),
    );
    offsets.sort(
      (a, b) => Math.abs(a.dx) + Math.abs(a.dy) - (Math.abs(b.dx) + Math.abs(b.dy)),
    );

    const fits = (x: number, y: number): boolean => {
      if (x < 5 || y < 5) return false;
      if (x + base.width > viewport.width - 5) return false;
      if (y + base.height > viewport.height - 5) return false;
      const candidate = { x, y, width: base.width, height: base.height };
      if (placed.some((other) => boxesOverlap(candidate, other))) return false;
      if (stations.some((other) => other.plate && boxesOverlap(candidate, other.plate, 3))) {
        return false;
      }
      for (const other of stations) {
        if (other.nodeId === station.nodeId) continue;
        if (boxesOverlap(candidate, other.yard.polygonBox)) return false;
        if (convexPolygonsOverlap(labelQuad(candidate), other.footprint, 0)) return false;
      }
      return true;
    };

    const chosen =
      offsets
        .map((offset) => ({ x: base.x + offset.dx, y: base.y + offset.dy }))
        .find((candidate) => fits(candidate.x, candidate.y)) ?? { x: base.x, y: base.y };

    station.labelBox = { ...station.labelBox, x: chosen.x, y: chosen.y };
    placed.push(station.labelBox);
  }
}

export interface IsoScene {
  viewport: IsoViewport;
  stations: Record<string, IsoStation>;
  routes: Record<string, IsoRoute>;
  bounds: IsoBounds;
}

export interface IsoSceneOptions extends IsoViewportOptions {
  labels?: Record<string, string>;
  /** World-space height reserved per node (building + crane + label clearance). */
  heights?: Record<string, number>;
  /** Nodes whose floating sign is not rendered (the landmark uses a base plate). */
  hideLabels?: string[];
  /** Anchored plates to place before floating labels (landmark signage). */
  plates?: Record<string, { width: number; height: number }>;
}

function lift(point: IsoPoint, height: number): IsoPoint {
  return { x: point.x, y: point.y - height };
}

function buildStation(
  station: StationLayout,
  label: string,
  viewport: IsoViewport,
  labelHeight: number,
): IsoStation {
  const footprint = projectedFootprint(
    station,
    viewport,
    station.halfWidth,
    station.halfDepth,
    station.rotation,
  );
  const height = ISO_BLOCK_HEIGHT * viewport.scale;

  const topFace = footprint.map((corner) => lift(corner, height));
  const right = footprint[1]!;
  const bottom = footprint[2]!;
  const left = footprint[3]!;
  const rightT = topFace[1]!;
  const bottomT = topFace[2]!;
  const leftT = topFace[3]!;

  const center = toScreen(station, viewport);
  const topCenter = lift(center, height);
  // Highest silhouette point of the plot including its building volume.
  const roofTop = toScreen(
    {
      x: station.x - station.halfWidth,
      y: station.y - station.halfDepth,
      z: labelHeight,
    },
    viewport,
  );
  const width = stationLabelWidth(label);
  const antenna = {
    from: roofTop,
    to: { x: roofTop.x, y: roofTop.y - ISO_ANTENNA_HEIGHT },
  };
  const labelBottom = antenna.to.y - 3;

  // Yard sits straight in front of the plot (local +y), rotated with it.
  const footprintBottom = Math.max(...footprint.map((point) => point.y));
  const yardCenter = { x: center.x, y: footprintBottom + 14 };
  const yardHalfWidth =
    (ISO_YARD_HALF_WIDTH + ISO_YARD_HALF_DEPTH) * ISO_COS30 * viewport.scale * 0.95;
  const yardHalfHeight =
    (ISO_YARD_HALF_WIDTH + ISO_YARD_HALF_DEPTH) * ISO_SIN30 * viewport.scale * 0.95;
  const yard = {
    polygon: [
      { x: yardCenter.x, y: yardCenter.y - yardHalfHeight },
      { x: yardCenter.x + yardHalfWidth, y: yardCenter.y },
      { x: yardCenter.x, y: yardCenter.y + yardHalfHeight },
      { x: yardCenter.x - yardHalfWidth, y: yardCenter.y },
    ],
    polygonBox: {
      x: yardCenter.x - yardHalfWidth,
      y: yardCenter.y - yardHalfHeight,
      width: yardHalfWidth * 2,
      height: yardHalfHeight * 2,
    },
    center: yardCenter,
    columnGap: Math.max(30, 34 * viewport.scale),
    rowGap: Math.max(10, 12 * viewport.scale),
  };

  return {
    nodeId: station.nodeId,
    world: { x: station.x, y: station.y },
    viewport,
    halfWidth: station.halfWidth,
    halfDepth: station.halfDepth,
    rotation: station.rotation,
    center,
    height,
    footprint,
    topFace,
    leftFace: [bottom, left, leftT, bottomT],
    rightFace: [right, bottom, bottomT, rightT],
    baseRx: (Math.max(...footprint.map((point) => point.x)) - Math.min(...footprint.map((point) => point.x))) / 2,
    baseRy: (Math.max(...footprint.map((point) => point.y)) - Math.min(...footprint.map((point) => point.y))) / 2,
    topCenter,
    labelBox: {
      x: center.x - width / 2,
      y: labelBottom - ISO_LABEL_HEIGHT,
      width,
      height: ISO_LABEL_HEIGHT,
    },
    antenna,
    yard,
  };
}

/** Build the whole projected scene once per layout/workflow change. */
export function buildIsoScene(layout: RailroadLayout, options: IsoSceneOptions = {}): IsoScene {
  // Bounds are computed in raw projection space (unscaled) then fitted once.
  // Rooves and the ground footprint both contribute so extruded blocks never clip.
  const rawPoints: IsoPoint[] = [];
  for (const station of Object.values(layout.stations)) {
    rawPoints.push(...projectedFootprint(station, rawViewport()));
    rawPoints.push(
      ...projectedFootprint(station, rawViewport()).map((corner) => lift(corner, ISO_BLOCK_HEIGHT)),
    );
    rawPoints.push(
      projectPoint({
        x: station.x - ISO_FOOTPRINT_HALF_WIDTH,
        y: station.y - ISO_FOOTPRINT_HALF_DEPTH,
        z:
          (options.heights?.[station.nodeId] ?? ISO_BLOCK_HEIGHT) +
          ISO_LABEL_GAP +
          ISO_LABEL_HEIGHT,
      }),
    );
    rawPoints.push(
      projectPoint({ x: station.x + ISO_YARD_OFFSET, y: station.y + ISO_YARD_OFFSET }),
    );
  }
  for (const route of Object.values(layout.routes)) {
    for (let step = 0; step <= 24; step += 1) {
      rawPoints.push(cubicPoint(projectRouteRaw(route), step / 24));
    }
  }

  const bounds = boundsOfPoints(rawPoints);
  const viewport = fitIsoViewport(bounds, {
    ...options,
    topMargin: options.topMargin ?? ISO_LABEL_GAP + ISO_LABEL_HEIGHT,
    bottomMargin: options.bottomMargin ?? 52,
  });

  const stations: Record<string, IsoStation> = {};
  for (const station of Object.values(layout.stations)) {
    stations[station.nodeId] = buildStation(
      station,
      options.labels?.[station.nodeId] ?? station.nodeId,
      viewport,
      options.heights?.[station.nodeId] ?? ISO_BLOCK_HEIGHT,
    );
  }

  const routes: Record<string, IsoRoute> = {};
  for (const route of Object.values(layout.routes)) {
    routes[route.routeId] = projectRoute(route, viewport);
  }

  const hidden = new Set(options.hideLabels ?? []);
  placeStationPlates(Object.values(stations), viewport, options.plates ?? {});
  placeStationLabels(
    Object.values(stations).filter((station) => !hidden.has(station.nodeId)),
    viewport,
  );

  return { viewport, stations, routes, bounds };
}

function rawViewport(): IsoViewport {
  return {
    width: ISO_VIEWBOX_WIDTH,
    height: ISO_VIEWBOX_HEIGHT,
    padding: 0,
    scale: 1,
    offsetX: 0,
    offsetY: 0,
  };
}

function projectRouteRaw(route: RouteGeometry) {
  return {
    routeId: route.routeId,
    from: route.from,
    to: route.to,
    condition: route.condition,
    p0: projectPoint(route.p0),
    p1: projectPoint(route.p1),
    p2: projectPoint(route.p2),
    p3: projectPoint(route.p3),
    path: '',
  };
}

// ---------------------------------------------------------------------------
// Geometry predicates (exported for tests)
// ---------------------------------------------------------------------------

export function pointInPolygon(point: IsoPoint, polygon: IsoPoint[]): boolean {
  let inside = false;
  for (let index = 0, previous = polygon.length - 1; index < polygon.length; previous = index++) {
    const a = polygon[index]!;
    const b = polygon[previous]!;
    const crosses =
      a.y > point.y !== b.y > point.y &&
      point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y || Number.EPSILON) + a.x;
    if (crosses) inside = !inside;
  }
  return inside;
}

function axesOf(polygon: IsoPoint[]): IsoPoint[] {
  const axes: IsoPoint[] = [];
  for (let index = 0; index < polygon.length; index += 1) {
    const a = polygon[index]!;
    const b = polygon[(index + 1) % polygon.length]!;
    const edgeX = b.x - a.x;
    const edgeY = b.y - a.y;
    const length = Math.hypot(edgeX, edgeY) || 1;
    axes.push({ x: -edgeY / length, y: edgeX / length });
  }
  return axes;
}

function projectRange(polygon: IsoPoint[], axis: IsoPoint): { min: number; max: number } {
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (const point of polygon) {
    const value = point.x * axis.x + point.y * axis.y;
    if (value < min) min = value;
    if (value > max) max = value;
  }
  return { min, max };
}

/** Separating-axis overlap test for two convex polygons (station rhombi). */
export function convexPolygonsOverlap(a: IsoPoint[], b: IsoPoint[], epsilon = 0.5): boolean {
  for (const axis of [...axesOf(a), ...axesOf(b)]) {
    const rangeA = projectRange(a, axis);
    const rangeB = projectRange(b, axis);
    if (rangeA.max <= rangeB.min + epsilon || rangeB.max <= rangeA.min + epsilon) return false;
  }
  return true;
}
