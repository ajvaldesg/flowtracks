import { useMemo } from 'react';
import { theme } from '../../config/theme';
import type { WorkflowExecution } from '../../domain/execution';
import { computeStageLoad, findBottleneck } from '../../utils/metrics';
import type { WorkflowRendererProps } from '../types';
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
}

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
      const geometry = layout.routes[execution.transition.routeId];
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
    const station = layout.stations[stageId];
    if (!station) continue;
    list.forEach((execution, index) => {
      const column = index % 2;
      const row = Math.floor(index / 2);
      placements.push({
        execution,
        x: station.x + (column - 0.5) * 64,
        y: station.y + 64 + row * 15,
        angle: 0,
        compact: list.length > 1,
        docked: true,
        showLabel: index < 2,
      });
    });
  }

  const totalWidth = layout.width;

  return (
    <div className="ft-map-scroll relative h-full w-full overflow-auto">
      <svg
        viewBox={`0 0 ${totalWidth} ${layout.height}`}
        style={{ width: `${viewScale * 100}%`, height: `${viewScale * 100}%` }}
        className="min-h-[420px] min-w-[880px]"
        role="img"
        aria-label={`${workflow.name} railroad map with ${visible.length} visible executions`}
      >
        <defs>
          <pattern id="ft-grid" width="28" height="28" patternUnits="userSpaceOnUse">
            <path
              d="M 28 0 L 0 0 0 28"
              fill="none"
              stroke={theme.grid}
              strokeWidth="0.7"
              opacity="0.5"
            />
          </pattern>
          <radialGradient id="ft-vignette" cx="50%" cy="42%" r="72%">
            <stop offset="0%" stopColor="#0b1a2e" stopOpacity="0.75" />
            <stop offset="100%" stopColor={theme.background} stopOpacity="0.98" />
          </radialGradient>
        </defs>

        <rect width={totalWidth} height={layout.height} fill="url(#ft-vignette)" />
        <rect width={totalWidth} height={layout.height} fill="url(#ft-grid)" />

        <g aria-hidden="true" opacity={0.5}>
          <text
            x={28}
            y={34}
            fontSize={9}
            fill={theme.textMuted}
            style={{ letterSpacing: '0.22em' }}
          >
            WORKFLOW OPERATIONS MAP
          </text>
          <text
            x={28}
            y={50}
            fontSize={8}
            fill={theme.textMuted}
            style={{ letterSpacing: '0.16em' }}
          >
            {workflow.name.toUpperCase()} · v{workflow.version} · SYNTHETIC TELEMETRY
          </text>
        </g>

        {Object.values(layout.routes).map((geometry) => {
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

        {workflow.nodes.map((node) => {
          const station = layout.stations[node.id];
          if (!station) return null;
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
              x={station.x}
              y={station.y}
              status={status}
              activeWorkers={load?.active ?? 0}
              waitingCount={load?.waiting ?? 0}
              dockedCount={dockedByStage.get(node.id)?.length ?? 0}
              bottleneck={bottleneck === node.id}
              selected={false}
              onSelect={onNodeSelect}
            />
          );
        })}

        {[...dockedByStage.entries()].map(([stageId, list]) => {
          const station = layout.stations[stageId];
          if (!station || list.length === 0) return null;
          const columns = Math.min(list.length, 2);
          const rows = Math.ceil(list.length / 2);
          const width = columns * 64 + 14;
          const height = rows * 15 + 14;
          return (
            <rect
              key={`yard-${stageId}`}
              x={station.x - width / 2}
              y={station.y + 54}
              width={width}
              height={height}
              rx={5}
              fill="#060d18"
              stroke="#16243a"
              strokeWidth={0.8}
              aria-hidden="true"
            />
          );
        })}

        {placements.map(({ execution, x, y, angle, compact, docked, showLabel }) => (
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
            onSelect={onExecutionSelect}
          />
        ))}
      </svg>
    </div>
  );
}
