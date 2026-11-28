import { theme } from '../../config/theme';
import type { WorkflowNode } from '../../domain/workflow';
import { STATION_HEIGHT, STATION_WIDTH } from './railroadLayout';

export interface StationProps {
  node: WorkflowNode;
  x: number;
  y: number;
  status: 'inactive' | 'active' | 'waiting' | 'failed' | 'passed';
  activeWorkers: number;
  waitingCount: number;
  dockedCount: number;
  bottleneck: boolean;
  selected: boolean;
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

export function Station({
  node,
  x,
  y,
  status,
  activeWorkers,
  waitingCount,
  dockedCount,
  bottleneck,
  selected,
  onSelect,
}: StationProps) {
  const color = STATUS_COLORS[status];
  const halfWidth = STATION_WIDTH / 2;
  const halfHeight = STATION_HEIGHT / 2;
  const ariaLabel = `${node.label}, ${TYPE_LABEL[node.type]}, status ${status}`;

  return (
    <g
      transform={`translate(${x} ${y})`}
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
        <rect
          x={-halfWidth - 10}
          y={-halfHeight - 10}
          width={STATION_WIDTH + 20}
          height={STATION_HEIGHT + 20}
          rx={14}
          fill="none"
          stroke={theme.warning}
          strokeDasharray="6 5"
          strokeOpacity={0.7}
          className="ft-bottleneck"
        />
      )}

      {/* soft status glow */}
      <rect
        x={-halfWidth - 4}
        y={-halfHeight - 4}
        width={STATION_WIDTH + 8}
        height={STATION_HEIGHT + 8}
        rx={12}
        fill={color}
        opacity={status === 'inactive' ? 0.04 : 0.09}
      />

      {/* abstract terminal building */}
      <rect
        x={-halfWidth}
        y={-halfHeight}
        width={STATION_WIDTH}
        height={STATION_HEIGHT}
        rx={9}
        fill={theme.surface}
        stroke={selected ? color : theme.border}
        strokeWidth={selected ? 2 : 1.2}
      />
      <path
        d={`M ${-halfWidth + 10} ${-halfHeight} L ${-halfWidth + 10} ${halfHeight} M ${halfWidth - 10} ${-halfHeight} L ${halfWidth - 10} ${halfHeight}`}
        stroke={theme.border}
        strokeWidth={1}
        opacity={0.6}
      />
      <line
        x1={0}
        y1={-halfHeight}
        x2={0}
        y2={-halfHeight - 18}
        stroke={color}
        strokeOpacity={0.6}
      />
      <circle cx={0} cy={-halfHeight - 20} r={2.6} fill={color} />

      <text x={0} y={-10} textAnchor="middle" fontSize={16} fill={color} aria-hidden="true">
        {TYPE_GLYPH[node.type]}
      </text>
      <text
        x={0}
        y={10}
        textAnchor="middle"
        fontSize={12.5}
        fontWeight={600}
        fill={theme.textPrimary}
        style={{ letterSpacing: '0.01em' }}
      >
        {node.label.length > 17 ? `${node.label.slice(0, 16)}…` : node.label}
      </text>
      <text
        x={0}
        y={26}
        textAnchor="middle"
        fontSize={8.2}
        fill={theme.textMuted}
        style={{ letterSpacing: '0.14em', textTransform: 'uppercase' }}
      >
        {TYPE_LABEL[node.type]}
      </text>

      {waitingCount > 0 && (
        <g transform={`translate(${halfWidth - 12} ${-halfHeight + 8})`}>
          <circle r={7} fill={theme.warning} opacity={0.16} />
          <text textAnchor="middle" y={3} fontSize={8} fill={theme.warning} fontWeight={700}>
            {waitingCount}
          </text>
        </g>
      )}

      {dockedCount > 1 && (
        <g transform={`translate(${-halfWidth + 9} ${-halfHeight + 8})`}>
          <rect
            x={-4}
            y={-5}
            width={22}
            height={11}
            rx={3}
            fill={theme.background}
            opacity={0.75}
          />
          <text x={7} y={3} textAnchor="middle" fontSize={8} fill={theme.accent} fontWeight={700}>
            ×{dockedCount}
          </text>
        </g>
      )}

      {activeWorkers > 0 && (
        <g transform={`translate(${-halfWidth + 13} ${halfHeight - 9})`} aria-hidden="true">
          {Array.from({ length: Math.min(activeWorkers, 3) }, (_, index) => (
            <circle
              key={index}
              cx={index * 7}
              cy={0}
              r={2.1}
              fill={theme.accent}
              className="ft-worker"
              style={{ animationDelay: `${index * 160}ms` }}
            />
          ))}
        </g>
      )}
    </g>
  );
}
