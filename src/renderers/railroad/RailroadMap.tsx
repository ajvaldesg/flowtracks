import { memo, useMemo } from 'react';
import { theme } from '../../config/theme';
import type { WorkflowExecution } from '../../domain/execution';
import { computeStageLoad, findBottleneck } from '../../utils/metrics';
import type { WorkflowRendererProps } from '../types';
import {
  CITY_FILLERS,
  CITY_PLAZA,
  PRODUCT_TOWER_MAX_FLOORS,
  actualTopHeight,
  buildingKindFor,
  buildingSpec,
  plotFor,
  productFloors,
  productSiteActive,
} from './city';
import { isoBox, toScreen, type IsoViewport } from './isometric';
import { buildIsoScene } from './isometric';
import { Station, type StationProps } from './Station';
import { Track } from './Track';
import { Train } from './Train';
import { buildRailroadLayout, cubicAngle, cubicPoint } from './railroadLayout';

const HISTORY_VISIBLE_MS = 6500;

interface TrainPlacement {
  execution: WorkflowExecution;
  x: number;
  y: number;
  angle: number;
  compact: boolean;
  docked: boolean;
  showLabel: boolean;
  labelOffset: number;
}

/** Static distant skyline; pure chrome, deterministic, drawn behind the city. */
const SKYLINE = Array.from({ length: 17 }, (_, index) => {
  const hash = (index * 2654435761) >>> 0;
  return {
    x: 26 + index * 51,
    width: 30 + ((hash >> 3) % 16),
    height: 22 + ((hash >> 7) % 42),
    notch: (hash >> 11) % 2 === 0,
  };
});

/** Static map chrome: vignette, projected grid, distant skyline and watermark. */
const CityBackdrop = memo(function CityBackdrop({
  width,
  height,
  title,
  version,
}: {
  width: number;
  height: number;
  title: string;
  version: string;
}) {
  const baseY = 96;
  return (
    <g aria-hidden="true">
      <rect width={width} height={height} fill="url(#ft-vignette)" />
      <rect width={width} height={height} fill="url(#ft-grid)" />
      <g opacity={0.55}>
        {SKYLINE.map((building, index) => (
          <g key={index}>
            <rect
              x={building.x}
              y={baseY - building.height}
              width={building.width}
              height={building.height + 40}
              fill="#0a1526"
              stroke="#132239"
              strokeWidth={0.6}
            />
            {building.notch && (
              <rect
                x={building.x + building.width * 0.32}
                y={baseY - building.height - 6}
                width={building.width * 0.28}
                height={7}
                fill="#0a1526"
                stroke="#132239"
                strokeWidth={0.6}
              />
            )}
            {[0, 1].map((row) =>
              [0, 1].map((column) => (
                <rect
                  key={`${row}-${column}`}
                  x={building.x + 6 + column * 10}
                  y={baseY - building.height + 8 + row * 11}
                  width={3.4}
                  height={3.4}
                  fill={index % 5 === 0 ? theme.warning : theme.accent}
                  opacity={0.12 + ((index + row + column) % 3) * 0.05}
                />
              )),
            )}
          </g>
        ))}
      </g>
      <rect x={0} y={baseY - 44} width={width} height={86} fill="url(#ft-haze)" />
      <g opacity={0.5}>
        <text x={28} y={34} fontSize={9} fill={theme.textMuted} style={{ letterSpacing: '0.22em' }}>
          FLOWTRACKS CITY · OPERATIONS MAP
        </text>
        <text x={28} y={50} fontSize={8} fill={theme.textMuted} style={{ letterSpacing: '0.16em' }}>
          {title.toUpperCase()} · v{version} · SYNTHETIC TELEMETRY
        </text>
      </g>
    </g>
  );
});

/** Static background blocks and the central plaza (chrome, not domain state). */
const CityLife = memo(function CityLife({ viewport }: { viewport: IsoViewport }) {
  const plaza = isoBox(CITY_PLAZA, CITY_PLAZA.halfWidth, CITY_PLAZA.halfDepth, 0, 0.4, viewport);
  const monument = isoBox(
    CITY_PLAZA,
    CITY_PLAZA.monumentHalfWidth,
    CITY_PLAZA.monumentHalfWidth,
    0.4,
    CITY_PLAZA.monumentHeight,
    viewport,
  );
  return (
    <g aria-hidden="true">
      {CITY_FILLERS.map((block, index) => {
        const box = isoBox(block, block.halfWidth, block.halfDepth, 0, block.height, viewport);
        return (
          <g key={index}>
            <polygon points={box.leftFace.map((p) => `${p.x},${p.y}`).join(' ')} fill="#0c1626" stroke="#111d30" strokeWidth={0.6} />
            <polygon points={box.rightFace.map((p) => `${p.x},${p.y}`).join(' ')} fill="#091321" stroke="#0f1a2b" strokeWidth={0.6} />
            <polygon points={box.top.map((p) => `${p.x},${p.y}`).join(' ')} fill="#122033" stroke="#16243a" strokeWidth={0.6} />
            <rect
              x={box.top[2]!.x - 9}
              y={box.top[2]!.y - 7}
              width={4}
              height={2.6}
              rx={0.6}
              fill={theme.warning}
              opacity={0.14}
            />
          </g>
        );
      })}
      <polygon
        points={plaza.top.map((p) => `${p.x},${p.y}`).join(' ')}
        fill="#0d1826"
        stroke="#1a2a3e"
        strokeWidth={0.7}
      />
      <polygon
        points={plaza.top.map((p) => `${p.x},${p.y}`).join(' ')}
        fill="none"
        stroke="#22334a"
        strokeWidth={0.5}
        strokeDasharray="3 3"
        opacity={0.6}
      />
      <polygon points={monument.leftFace.map((p) => `${p.x},${p.y}`).join(' ')} fill="#1b2635" stroke="#0b1421" strokeWidth={0.5} />
      <polygon points={monument.rightFace.map((p) => `${p.x},${p.y}`).join(' ')} fill="#141d29" stroke="#0b1421" strokeWidth={0.5} />
      <polygon points={monument.top.map((p) => `${p.x},${p.y}`).join(' ')} fill="#2c3b50" />
      {[-18, 18].map((dx) => {
        const at = toScreen({ x: CITY_PLAZA.x + dx, y: CITY_PLAZA.y + 12, z: 0 }, viewport);
        return (
          <g key={dx}>
            <line x1={at.x} y1={at.y} x2={at.x} y2={at.y - 5} stroke="#2a3a2c" strokeWidth={0.9} />
            <circle cx={at.x} cy={at.y - 6.4} r={2.4} fill="#1c3a2a" stroke="#2f5a3d" strokeWidth={0.4} />
          </g>
        );
      })}
    </g>
  );
});

export function RailroadMap({
  workflow,
  executions,
  selectedExecutionId,
  onExecutionSelect,
  onNodeSelect,
  simTime,
  viewScale = 1,
  reducedMotion,
}: WorkflowRendererProps) {
  const layout = useMemo(
    () =>
      buildRailroadLayout(
        workflow,
        Object.fromEntries(workflow.nodes.map((node) => [node.id, plotFor(node)])),
      ),
    [workflow],
  );
  const floors = useMemo(() => productFloors(executions), [executions]);
  const activeSite = useMemo(() => productSiteActive(executions), [executions]);

  const heights = useMemo(() => {
    const map: Record<string, number> = {};
    for (const node of workflow.nodes) {
      const kind = buildingKindFor(node);
      // Reserve the full tower up front so growing releases never rescale the map.
      map[node.id] =
        kind === 'product'
          ? actualTopHeight(kind, PRODUCT_TOWER_MAX_FLOORS) + 34
          : buildingSpec(kind).height;
    }
    return map;
  }, [workflow.nodes]);

  const scene = useMemo(
    () =>
      buildIsoScene(layout, {
        labels: Object.fromEntries(workflow.nodes.map((node) => [node.id, node.label])),
        heights,
        hideLabels: ['production'],
        plates: { production: { width: 158, height: 21 } },
      }),
    [layout, workflow.nodes, heights],
  );
  const forwardRoutes = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const route of workflow.routes) {
      if (route.condition === 'success' || route.condition === 'start') {
        counts[route.from] = (counts[route.from] ?? 0) + 1;
      }
    }
    return counts;
  }, [workflow.routes]);
  const loads = useMemo(() => computeStageLoad(workflow, executions), [workflow, executions]);
  const bottleneck = useMemo(() => findBottleneck(workflow, executions), [workflow, executions]);

  const visible = executions.filter((execution) => {
    if (!['completed', 'failed', 'cancelled'].includes(execution.status)) return true;
    const finishedAt = execution.completedAt ?? execution.createdAt;
    return simTime - finishedAt < HISTORY_VISIBLE_MS;
  });

  const placements: TrainPlacement[] = [];
  const dockedByStage = new Map<string, WorkflowExecution[]>();

  for (const execution of visible) {
    if (execution.transition) {
      const geometry = scene.routes[execution.transition.routeId];
      if (!geometry) continue;
      const span = execution.transition.endAt - execution.transition.startAt;
      const t = span <= 0 ? 1 : (simTime - execution.transition.startAt) / span;
      const point = cubicPoint(geometry, t);
      placements.push({
        execution,
        x: point.x,
        y: point.y,
        angle: cubicAngle(geometry, t),
        compact: false,
        docked: false,
        showLabel: t > 0.24 && t < 0.76,
        labelOffset: 0,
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
    const station = scene.stations[stageId];
    if (!station) continue;
    const columns = Math.min(list.length, 2);
    list.forEach((execution, index) => {
      const column = index % 2;
      const row = Math.floor(index / 2);
      const columnOffset = columns === 1 ? 0 : (column - 0.5) * station.yard.columnGap;
      placements.push({
        execution,
        x: station.yard.center.x + columnOffset,
        y: station.yard.center.y + row * station.yard.rowGap,
        angle: 0,
        compact: list.length > 1,
        docked: true,
        showLabel: list.length <= 2,
        labelOffset: index,
      });
    });
  }

  // Painter's order: further ground points first, nearer trains on top.
  placements.sort((a, b) => a.y - b.y);
  const orderedStations = Object.values(scene.stations).sort((a, b) => a.center.y - b.center.y);
  return (
    <div className="ft-map-scroll relative h-full w-full overflow-auto">
      <svg
        viewBox={`0 0 ${scene.viewport.width} ${scene.viewport.height}`}
        style={{ width: `${viewScale * 100}%`, height: `${viewScale * 100}%` }}
        className="h-full w-full"
        role="img"
        aria-label={`${workflow.name} isometric city map with ${visible.length} visible executions`}
      >
        <defs>
          <pattern id="ft-grid" width="52" height="30" patternUnits="userSpaceOnUse">
            <path
              d="M 0 0 L 52 30 M 52 0 L 0 30"
              fill="none"
              stroke={theme.grid}
              strokeWidth="0.8"
              opacity="0.55"
            />
          </pattern>
          <radialGradient id="ft-vignette" cx="50%" cy="42%" r="72%">
            <stop offset="0%" stopColor="#0b1a2e" stopOpacity="0.78" />
            <stop offset="100%" stopColor={theme.background} stopOpacity="0.98" />
          </radialGradient>
          <linearGradient id="ft-haze" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0b1a2e" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#0b1a2e" stopOpacity="0" />
          </linearGradient>
        </defs>

        <CityBackdrop
          width={scene.viewport.width}
          height={scene.viewport.height}
          title={workflow.name}
          version={workflow.version}
        />

        <CityLife viewport={scene.viewport} />

        {Object.values(scene.routes).map((geometry) => {
          const activeExecution = visible.find(
            (execution) => execution.transition?.routeId === geometry.routeId,
          );
          const activeColor = activeExecution
            ? activeExecution.status === 'retrying'
              ? theme.warning
              : theme.accent
            : undefined;
          return (
            <Track
              key={geometry.routeId}
              geometry={geometry}
              active={Boolean(activeExecution)}
              activeColor={activeColor}
              reducedMotion={reducedMotion}
              junction={(forwardRoutes[geometry.from] ?? 0) > 1}
            />
          );
        })}

        {orderedStations.map((geometry) => {
          const node = workflow.nodes.find((item) => item.id === geometry.nodeId);
          if (!node) return null;
          const load = loads.find((item) => item.nodeId === node.id);
          const passed = executions.some(
            (execution) => execution.stageStates[node.id]?.status === 'passed',
          );
          const status: StationProps['status'] =
            (load?.waiting ?? 0) > 0
              ? 'waiting'
              : (load?.active ?? 0) > 0
                ? 'active'
                : (load?.failed ?? 0) > 0
                  ? 'failed'
                  : passed
                    ? 'passed'
                    : 'inactive';
          return (
            <Station
              key={node.id}
              node={node}
              geometry={geometry}
              status={status}
              activeWorkers={load?.active ?? 0}
              waitingCount={load?.waiting ?? 0}
              dockedCount={dockedByStage.get(node.id)?.length ?? 0}
              bottleneck={bottleneck === node.id}
              selected={false}
              floors={node.id === 'production' ? floors : 0}
              activeSite={node.id === 'production' && activeSite}
              reducedMotion={reducedMotion}
              onSelect={onNodeSelect}
            />
          );
        })}

        {placements.map(({ execution, x, y, angle, compact, docked, showLabel, labelOffset }) => (
          <Train
            key={execution.id}
            execution={execution}
            x={x}
            y={y}
            angle={angle}
            selected={selectedExecutionId === execution.id}
            compact={compact}
            docked={docked}
            showLabel={showLabel}
            labelOffset={labelOffset}
            onSelect={onExecutionSelect}
          />
        ))}
      </svg>
    </div>
  );
}
