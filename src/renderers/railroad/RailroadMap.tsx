import { memo, useMemo } from 'react';
import { theme } from '../../config/theme';
import type { WorkflowExecution } from '../../domain/execution';
import { computeStageLoad, findBottleneck } from '../../utils/metrics';
import type { WorkflowRendererProps } from '../types';
import {
  actualTopHeight,
  buildingKindFor,
  buildingSpec,
  productFloors,
  productSiteActive,
} from './city';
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
  const layout = useMemo(() => buildRailroadLayout(workflow), [workflow]);
  const floors = useMemo(() => productFloors(executions), [executions]);
  const activeSite = useMemo(() => productSiteActive(executions), [executions]);

  const heights = useMemo(() => {
    const map: Record<string, number> = {};
    for (const node of workflow.nodes) {
      const kind = buildingKindFor(node);
      map[node.id] =
        kind === 'product' ? actualTopHeight(kind, floors) + 8 : buildingSpec(kind).height;
    }
    return map;
  }, [workflow.nodes, floors]);

  const scene = useMemo(
    () =>
      buildIsoScene(layout, {
        labels: Object.fromEntries(workflow.nodes.map((node) => [node.id, node.label])),
        heights,
        labelShift: { production: -52 },
      }),
    [layout, workflow.nodes, heights],
  );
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
        className="min-h-[420px] min-w-[860px]"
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
