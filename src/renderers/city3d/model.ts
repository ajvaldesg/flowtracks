import { CatmullRomCurve3, Vector3 } from 'three';
import type { WorkflowDefinition } from '../../domain/workflow';
import type { WorkflowExecution } from '../../domain/execution';
import { theme } from '../../config/theme';
import { productFloors, buildingKindFor, plotFor, type BuildingKind } from '../railroad/city';
import {
  buildRailroadLayout,
  cubicPoint,
  type RailroadLayout,
  type RouteGeometry,
} from '../railroad/railroadLayout';

/**
 * Pure model for the 3D city renderer. Everything here is deterministic and
 * WebGL-free so it can be unit tested in jsdom/node.
 */

export const RAIL_HEIGHT = 7;
export const CITY_YARD_HEIGHT = 0.6;
/** World units → three units (1:1 keeps the plan readable in tests). */
export const CITY_SCALE = 1;

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface Station3D {
  nodeId: string;
  kind: BuildingKind;
  /** Centre in three space. */
  position: Vec3Tuple;
  /** Plot half extents in world units. */
  halfWidth: number;
  halfDepth: number;
  rotation: number;
  /** Yacht/yard centre in front of the plot. */
  yard: Vec3Tuple;
  /** World layout coordinates (for labels/tests). */
  world: { x: number; y: number };
}

export interface Route3D {
  routeId: string;
  from: string;
  to: string;
  condition: string;
  curve: CatmullRomCurve3;
  points: Vector3[];
  /** True when the source district has more than one forward route. */
  junction: boolean;
}

export interface City3DModel {
  layout: RailroadLayout;
  stations: Station3D[];
  routes: Route3D[];
  /** Plan bounds in three space (centred on the origin). */
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  camera: { position: Vec3Tuple; target: Vec3Tuple; fov: number; distance: number };
  offset: { x: number; z: number };
}

const CONTAINER_PALETTE = [theme.accent, theme.queued, theme.warning, theme.danger, theme.success];

function hashString(value: string): number {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }
  return hash;
}

/** Deterministic container colour for one execution. */
export function containerColor(executionId: string, index = 0): string {
  return CONTAINER_PALETTE[(hashString(executionId) + index) % CONTAINER_PALETTE.length]!;
}

export interface TrainConsist {
  cars: number;
  containers: string[];
}

/** Freight consist derived only from execution state. */
export function trainConsist(execution: WorkflowExecution): TrainConsist {
  const cars = execution.retries > 0 ? 4 : 3;
  return {
    cars,
    containers: Array.from({ length: cars }, (_, index) =>
      index % 2 === 0
        ? containerColor(execution.id, 0)
        : containerColor(execution.id, index + 1),
    ),
  };
}

/** Sample a 2D cubic route into 3D points at rail height. */
export function sampleRoutePoints(
  route: RouteGeometry,
  offset: { x: number; z: number },
  steps = 18,
  railHeight = RAIL_HEIGHT,
): Vector3[] {
  const points: Vector3[] = [];
  for (let step = 0; step <= steps; step += 1) {
    const point = cubicPoint(route, step / steps);
    points.push(new Vector3(point.x - offset.x, railHeight, point.y - offset.z));
  }
  return points;
}

/** Camera framing that fits the plan for a given aspect ratio. */
export function cameraFraming(
  width: number,
  depth: number,
  aspect: number,
  fovDegrees = 35,
): { position: Vec3Tuple; target: Vec3Tuple; distance: number } {
  const fov = (fovDegrees * Math.PI) / 180;
  const halfWidth = Math.max(120, width / 2);
  const halfDepth = Math.max(120, depth / 2);
  // Fit the plan bounding box with a 10% margin. The tilted camera compresses
  // ground depth, so the depth term is scaled by the elevation sine.
  const elevation = (38 * Math.PI) / 180;
  const distanceForWidth = halfWidth / (Math.tan(fov / 2) * Math.max(0.55, aspect));
  const distanceForDepth = (halfDepth * Math.sin(elevation)) / Math.tan(fov / 2);
  const distance = Math.max(distanceForWidth, distanceForDepth) * 0.92;
  return {
    position: {
      x: 0,
      y: Math.sin(elevation) * distance,
      z: Math.cos(elevation) * distance,
    },
    target: { x: 0, y: -12, z: 0 },
    distance,
  };
}

export function buildCity3DModel(workflow: WorkflowDefinition): City3DModel {
  const plots = Object.fromEntries(workflow.nodes.map((node) => [node.id, plotFor(node)]));
  const layout = buildRailroadLayout(workflow, plots);

  const xs = Object.values(layout.stations).map((station) => station.x);
  const ys = Object.values(layout.stations).map((station) => station.y);
  const offset = {
    x: (Math.min(...xs) + Math.max(...xs)) / 2,
    z: (Math.min(...ys) + Math.max(...ys)) / 2,
  };

  const forwardCounts: Record<string, number> = {};
  for (const route of workflow.routes) {
    if (route.condition === 'success' || route.condition === 'start') {
      forwardCounts[route.from] = (forwardCounts[route.from] ?? 0) + 1;
    }
  }

  const stations: Station3D[] = Object.values(layout.stations).map((station) => {
    const x = station.x - offset.x;
    const z = station.y - offset.z;
    return {
      nodeId: station.nodeId,
      kind: buildingKindFor(
        workflow.nodes.find((node) => node.id === station.nodeId) ?? {
          id: station.nodeId,
          type: 'automated',
        },
      ),
      position: { x, y: 0, z },
      halfWidth: station.halfWidth,
      halfDepth: station.halfDepth,
      rotation: station.rotation,
      yard: {
        x,
        y: CITY_YARD_HEIGHT,
        z: z + station.halfDepth + 26,
      },
      world: { x: station.x, y: station.y },
    };
  });

  const routes: Route3D[] = Object.values(layout.routes).map((route) => {
    const points = sampleRoutePoints(route, offset);
    const curve = new CatmullRomCurve3(points, false, 'catmullrom', 0.35);
    return {
      routeId: route.routeId,
      from: route.from,
      to: route.to,
      condition: route.condition,
      curve,
      points,
      junction: (forwardCounts[route.from] ?? 0) > 1,
    };
  });

  const minX = Math.min(...stations.map((station) => station.position.x)) - 80;
  const maxX = Math.max(...stations.map((station) => station.position.x)) + 80;
  const minZ = Math.min(...stations.map((station) => station.position.z)) - 80;
  const maxZ = Math.max(...stations.map((station) => station.position.z)) + 80;

  return {
    layout,
    stations,
    routes,
    bounds: { minX, maxX, minZ, maxZ },
    offset,
    camera: { ...cameraFraming(maxX - minX, maxZ - minZ, 1.6), fov: 38 },
  };
}

export interface TrainPlacement3D {
  execution: WorkflowExecution;
  position: Vec3Tuple;
  /** Rotation around Y so the locomotive faces the travel direction. */
  heading: number;
  docked: boolean;
  /** 0..1 while travelling, -1 when parked. */
  progress: number;
  /** Anti-collision rule: mid-route or first two in a dock. */
  showLabel: boolean;
}

/**
 * Yaw for a train modelled along local +X so it follows a ground tangent.
 * Rotating +X by yaw θ about Y yields (cosθ, 0, −sinθ); solving for the tangent
 * gives θ = atan2(−tz, tx).
 */
export function headingForTangent(tangent: { x: number; z: number }): number {
  return Math.atan2(-tangent.z, tangent.x);
}

/** Derive every train pose from the simulation clock (no wall clock). */
export function trainPlacements(
  model: City3DModel,
  executions: WorkflowExecution[],
  simTime: number,
): TrainPlacement3D[] {
  const placements: TrainPlacement3D[] = [];
  const dockedByStage = new Map<string, WorkflowExecution[]>();
  const routeById = new Map(model.routes.map((route) => [route.routeId, route]));

  for (const execution of executions) {
    if (execution.transition) {
      const route = routeById.get(execution.transition.routeId);
      if (!route) continue;
      const span = execution.transition.endAt - execution.transition.startAt;
      const t = span <= 0 ? 1 : Math.min(1, Math.max(0, (simTime - execution.transition.startAt) / span));
      const point = route.curve.getPointAt(t);
      const tangent = route.curve.getTangentAt(t);
      placements.push({
        execution,
        position: { x: point.x, y: RAIL_HEIGHT + 1.6, z: point.z },
        heading: headingForTangent(tangent),
        docked: false,
        progress: t,
        showLabel: t > 0.22 && t < 0.78,
      });
      continue;
    }
    const stageId = execution.currentStageId;
    if (!stageId) continue;
    const list = dockedByStage.get(stageId) ?? [];
    list.push(execution);
    dockedByStage.set(stageId, list);
  }

  for (const [stageId, list] of dockedByStage) {
    const station = model.stations.find((item) => item.nodeId === stageId);
    if (!station) continue;
    list.forEach((execution, index) => {
      const column = index % 2;
      const row = Math.floor(index / 2);
      placements.push({
        execution,
        position: {
          x: station.yard.x + (list.length === 1 ? 0 : (column - 0.5) * 26),
          y: CITY_YARD_HEIGHT + 1.2,
          z: station.yard.z + row * 13,
        },
        // The dock platform is axis-aligned in three space, so a parked train
        // faces +X; only the travelling pose follows the curve tangent.
        heading: 0,
        docked: true,
        progress: -1,
        showLabel: index < 2,
      });
    });
  }

  return placements;
}

/** Floors for the product tower (clamped) — shared with the 2D renderer. */
export function towerFloors(executions: WorkflowExecution[]): number {
  return productFloors(executions);
}

export function activeConstruction(executions: WorkflowExecution[]): boolean {
  return executions.some(
    (execution) =>
      (execution.currentStageId === 'deploy' || execution.currentStageId === 'production') &&
      ['running', 'waiting', 'retrying', 'queued'].includes(execution.status),
  );
}
