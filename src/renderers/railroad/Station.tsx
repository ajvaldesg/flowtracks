import { memo } from 'react';
import { theme } from '../../config/theme';
import type { WorkflowNode } from '../../domain/workflow';
import { mixHex } from './color';
import { Building } from './Building';
import { buildingKindFor, buildingSpec, plotBox, poly, screenPoint } from './city';
import {
  ISO_LABEL_HEIGHT,
  ISO_YARD_OFFSET,
  type IsoPoint,
  type IsoStation,
  stationLabelText,
} from './isometric';

export interface StationProps {
  node: WorkflowNode;
  /** Projected isometric geometry (plot, label card, yard). */
  geometry: IsoStation;
  status: 'inactive' | 'active' | 'waiting' | 'failed' | 'passed';
  activeWorkers: number;
  waitingCount: number;
  dockedCount: number;
  bottleneck: boolean;
  selected: boolean;
  /** Completed releases → product tower floors. */
  floors: number;
  /** A release is currently in deploy/production. */
  activeSite: boolean;
  reducedMotion?: boolean;
  onSelect: (nodeId: string) => void;
}

const STATUS_COLORS: Record<StationProps['status'], string> = {
  inactive: theme.inactive,
  active: theme.accent,
  waiting: theme.warning,
  failed: theme.danger,
  passed: theme.success,
};

const TYPE_GLYPH: Record<WorkflowNode['type'], string> = {
  queue: '◇',
  automated: '⚙',
  human: '◉',
  terminal: '▲',
};

const TYPE_LABEL: Record<WorkflowNode['type'], string> = {
  queue: 'queue',
  automated: 'automated',
  human: 'human gate',
  terminal: 'terminal',
};

const CONTAINER_COLORS = [theme.accent, theme.queued, theme.warning, theme.danger, theme.success];

function StationComponent({
  node,
  geometry,
  status,
  activeWorkers,
  waitingCount,
  dockedCount,
  bottleneck,
  selected,
  floors,
  activeSite,
  reducedMotion,
  onSelect,
}: StationProps) {
  const color = STATUS_COLORS[status];
  const kind = buildingKindFor(node);
  const spec = buildingSpec(kind);
  const { center, baseRx, baseRy, labelBox, antenna, yard } = geometry;
  const ariaLabel = `${node.label}, ${TYPE_LABEL[node.type]}, status ${status}`;

  const activity =
    activeWorkers > 0 ? 1 : waitingCount > 0 ? 0.65 : status === 'passed' ? 0.5 : 0.16;
  const out = { x: labelBox.x + labelBox.width / 2, y: labelBox.y + labelBox.height };

  const workerBase: IsoPoint = screenPoint(geometry, -12, 22, 0.6);
  const parkedContainers =
    dockedCount === 0
      ? [
          { dx: ISO_YARD_OFFSET - 26, dy: ISO_YARD_OFFSET + 2, color: CONTAINER_COLORS[1]! },
          { dx: ISO_YARD_OFFSET + 12, dy: ISO_YARD_OFFSET - 2, color: CONTAINER_COLORS[2]! },
          { dx: ISO_YARD_OFFSET - 24, dy: ISO_YARD_OFFSET + 10, color: CONTAINER_COLORS[0]! },
        ]
      : [];

  return (
    <g
      role="button"
      tabIndex={0}
      aria-label={ariaLabel}
      aria-pressed={selected}
      className="cursor-pointer outline-none"
      onClick={(event) => {
        event.stopPropagation();
        onSelect(node.id);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onSelect(node.id);
        }
      }}
    >
      <title>{ariaLabel}</title>

      {bottleneck && (
        <ellipse
          cx={center.x}
          cy={center.y}
          rx={baseRx + 12}
          ry={baseRy + 8}
          fill="none"
          stroke={theme.warning}
          strokeWidth={1.1}
          strokeDasharray="5 4"
          strokeOpacity={0.75}
          className="ft-bottleneck"
        />
      )}

      {/* dock platform, parked cargo and ×N badge */}
      <g aria-hidden="true">
        <polygon
          points={poly(yard.polygon)}
          fill="#0b1523"
          fillOpacity={0.92}
          stroke={mixHex('#16243a', color, 0.2)}
          strokeWidth={0.9}
        />
        <polygon
          points={poly(
            yard.polygon.map((point) => ({
              x: yard.center.x + (point.x - yard.center.x) * 0.84,
              y: yard.center.y + (point.y - yard.center.y) * 0.84,
            })),
          )}
          fill="none"
          stroke="#1c2a42"
          strokeWidth={0.6}
          strokeOpacity={0.7}
        />
        {parkedContainers.map((cargo, index) => {
          const box = plotBox(geometry, cargo.dx, cargo.dy, 5.6, 3.4, 0.4, 4.6);
          return (
            <g key={index}>
              <polygon
                points={poly(box.leftFace)}
                fill={mixHex(cargo.color, '#000000', 0.4)}
                stroke="#050c17"
                strokeWidth={0.4}
              />
              <polygon
                points={poly(box.rightFace)}
                fill={mixHex(cargo.color, '#000000', 0.55)}
                stroke="#050c17"
                strokeWidth={0.4}
              />
              <polygon
                points={poly(box.top)}
                fill={mixHex(cargo.color, '#ffffff', 0.18)}
                stroke="#050c17"
                strokeWidth={0.4}
              />
            </g>
          );
        })}
        {dockedCount > 1 && (
          <g>
            <rect
              x={yard.polygon[1]!.x - 12}
              y={yard.polygon[1]!.y - 3}
              width={22}
              height={11}
              rx={3}
              fill={theme.background}
              fillOpacity={0.92}
              stroke="#1c2a42"
              strokeWidth={0.6}
            />
            <text
              x={yard.polygon[1]!.x - 1}
              y={yard.polygon[1]!.y + 5}
              textAnchor="middle"
              fontSize={8}
              fontWeight={700}
              fill={theme.accent}
            >
              ×{dockedCount}
            </text>
          </g>
        )}
      </g>

      <Building
        node={node}
        geometry={geometry}
        statusColor={color}
        activity={activity}
        floors={floors}
        activeSite={activeSite}
        reducedMotion={reducedMotion}
      />

      {/* workers on the plot edge */}
      {activeWorkers > 0 && (
        <g aria-hidden="true">
          {Array.from({ length: Math.min(activeWorkers, 3) }, (_, index) => (
            <circle
              key={index}
              cx={workerBase.x + (index - 1) * 5.4}
              cy={workerBase.y - 2}
              r={1.9}
              fill={theme.accent}
              className="ft-worker"
              style={{ animationDelay: `${index * 160}ms` }}
            />
          ))}
        </g>
      )}

      {/* floating label card — upright text, short leader line */}
      <line
        x1={antenna.to.x}
        y1={antenna.to.y}
        x2={out.x}
        y2={out.y}
        stroke={color}
        strokeOpacity={0.4}
        strokeWidth={0.9}
        strokeDasharray="2 2"
      />
      <rect
        x={labelBox.x}
        y={labelBox.y}
        width={labelBox.width}
        height={ISO_LABEL_HEIGHT}
        rx={5}
        fill="#060d18"
        fillOpacity={0.94}
        stroke={mixHex(theme.border, color, status === 'inactive' ? 0.15 : 0.5)}
        strokeWidth={0.9}
      />
      <circle cx={labelBox.x + 8} cy={labelBox.y + 11} r={2.6} fill={color} />
      <text
        x={labelBox.x + 15}
        y={labelBox.y + 14.5}
        fontSize={12}
        fontWeight={600}
        fill={theme.textPrimary}
        style={{ letterSpacing: '0.01em' }}
      >
        {stationLabelText(node.label)}
      </text>
      <text
        x={labelBox.x + 15}
        y={labelBox.y + 26}
        fontSize={7.4}
        fill={color}
        opacity={0.9}
        aria-hidden="true"
      >
        {TYPE_GLYPH[node.type]}
      </text>
      <text
        x={labelBox.x + 24}
        y={labelBox.y + 26}
        fontSize={7.4}
        fill={theme.textMuted}
        style={{ letterSpacing: '0.13em' }}
        aria-hidden="true"
      >
        {spec.name.toUpperCase()}
      </text>

      {waitingCount > 0 && (
        <g>
          <circle
            cx={labelBox.x + labelBox.width + 9}
            cy={labelBox.y + 10}
            r={7}
            fill={theme.background}
            fillOpacity={0.9}
          />
          <circle
            cx={labelBox.x + labelBox.width + 9}
            cy={labelBox.y + 10}
            r={5.4}
            fill={theme.warning}
            fillOpacity={0.18}
          />
          <text
            x={labelBox.x + labelBox.width + 9}
            y={labelBox.y + 13}
            textAnchor="middle"
            fontSize={7.6}
            fontWeight={700}
            fill={theme.warning}
          >
            {waitingCount}
          </text>
        </g>
      )}
    </g>
  );
}

export const Station = memo(StationComponent);
