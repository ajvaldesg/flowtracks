import { theme } from '../../config/theme';
import type { WorkflowExecution } from '../../domain/execution';
import { executionStatusMeta } from '../../config/theme';

export interface TrainProps {
  execution: WorkflowExecution;
  x: number;
  y: number;
  angle: number;
  selected: boolean;
  /** Compact docked trains hide their id label to avoid label collisions. */
  compact?: boolean;
  /** Docked trains place their label below the vehicle to clear the station. */
  docked?: boolean;
  /** Caller controls label visibility (e.g. hide near stations). */
  showLabel?: boolean;
  onSelect: (executionId: string) => void;
}

/**
 * A train represents one workflow execution. Visual state (colour, cars,
 * position) is entirely derived from domain state supplied by the engine.
 */
export function Train({
  execution,
  x,
  y,
  angle,
  selected,
  compact,
  docked,
  showLabel,
  onSelect,
}: TrainProps) {
  const meta = executionStatusMeta[execution.status];
  const cars = execution.retries > 0 ? 3 : 2;
  const statusText = `${execution.id}, ${meta.label}, at ${
    execution.transition ? 'transit' : (execution.currentStageId ?? 'unknown stage')
  }`;
  const isWaiting = execution.status === 'waiting';
  const scale = compact ? 0.78 : 1.2;

  return (
    <g
      transform={`translate(${x} ${y}) rotate(${angle})`}
      role="button"
      tabIndex={0}
      aria-label={statusText}
      aria-pressed={selected}
      className="cursor-pointer outline-none"
      onClick={(event) => {
        event.stopPropagation();
        onSelect(execution.id);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onSelect(execution.id);
        }
      }}
      opacity={execution.status === 'completed' ? 0.65 : 1}
    >
      <title>{statusText}</title>

      <g transform={`scale(${scale})`}>
        {selected && (
          <rect
            x={-52}
            y={-14}
            width={104}
            height={28}
            rx={8}
            fill="none"
            stroke={meta.color}
            strokeWidth={1.4}
          />
        )}

        {/* cars */}
        {Array.from({ length: cars }, (_, index) => {
          const offset = -14 - index * 15;
          return (
            <g key={index} transform={`translate(${offset} 0)`}>
              <rect
                x={-8}
                y={-6.5}
                width={14}
                height={13}
                rx={2.4}
                fill={theme.surfaceRaised}
                stroke={meta.color}
                strokeOpacity={0.55}
                strokeWidth={1}
              />
              <rect
                x={-6.5}
                y={-4.5}
                width={6}
                height={4}
                rx={1}
                fill={meta.color}
                opacity={0.35}
              />
            </g>
          );
        })}

        {/* locomotive */}
        <rect x={-10} y={-7.5} width={22} height={15} rx={3.4} fill={meta.color} opacity={0.9} />
        <rect
          x={-4}
          y={-5.4}
          width={9}
          height={6}
          rx={1.4}
          fill={theme.background}
          opacity={0.55}
        />
        <circle cx={10.5} cy={0} r={2.2} fill={theme.textPrimary} opacity={0.9} />
        <circle cx={-4} cy={9.4} r={2.2} fill={theme.inactive} />
        <circle cx={6} cy={9.4} r={2.2} fill={theme.inactive} />

        {isWaiting && <circle cx={0} cy={-13} r={2.4} fill={theme.warning} className="ft-worker" />}
      </g>

      {/* label stays upright; docked clusters only label the selected train */}
      {(selected || showLabel) && (
        <g transform={`rotate(${-angle})`}>
          <text
            x={0}
            y={docked ? -14 : -22}
            textAnchor="middle"
            fontSize={docked ? 9.5 : 10}
            fontWeight={700}
            fill={meta.color}
            style={{ letterSpacing: '0.04em' }}
          >
            {execution.id}
          </text>
        </g>
      )}
    </g>
  );
}
