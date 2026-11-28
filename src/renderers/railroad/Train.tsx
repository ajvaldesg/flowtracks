import { theme } from '../../config/theme';
import type { WorkflowExecution } from '../../domain/execution';
import { executionStatusMeta } from '../../config/theme';
import { mixHex } from './color';

export interface TrainProps {
  execution: WorkflowExecution;
  x: number;
  y: number;
  angle: number;
  selected: boolean;
  /** Compact docked trains hide their id label to avoid label collisions. */
  compact?: boolean;
  /** Docked trains place their label below the vehicle to clear the building. */
  docked?: boolean;
  /** Caller controls label visibility (e.g. hide near buildings). */
  showLabel?: boolean;
  /** Extra rows push docked labels down so column neighbours never collide. */
  labelOffset?: number;
  onSelect: (executionId: string) => void;
}

const ELEVATION = 4;
const CONTAINER_PALETTE = [theme.accent, theme.queued, theme.warning, theme.danger, theme.success];

function paletteIndex(seed: string): number {
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash * 31 + seed.charCodeAt(index)) >>> 0;
  }
  return hash % CONTAINER_PALETTE.length;
}

/**
 * A freight train represents one workflow execution: locomotive with cab,
 * windshield, headlight and bogies, plus platform cars carrying containers in a
 * per-execution colour. Orientation follows the projected route tangent; the
 * id label stays upright in screen space.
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
  labelOffset = 0,
  onSelect,
}: TrainProps) {
  const meta = executionStatusMeta[execution.status];
  const cars = execution.retries > 0 ? 3 : 2;
  const statusText = `${execution.id}, ${meta.label}, at ${
    execution.transition ? 'transit' : (execution.currentStageId ?? 'unknown stage')
  }`;
  const isWaiting = execution.status === 'waiting';
  const scale = compact ? 0.55 : 0.74;
  const cargoBase = CONTAINER_PALETTE[paletteIndex(execution.id)]!;

  return (
    <g
      transform={`translate(${x} ${y})`}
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
      opacity={execution.status === 'completed' ? 0.68 : 1}
    >
      <title>{statusText}</title>

      {/* ground shadow on the elevated viaduct */}
      <ellipse cx={0} cy={3.4} rx={24 * scale} ry={5 * scale} fill="#000000" opacity={0.4} />

      <g transform={`translate(0 ${-ELEVATION}) rotate(${angle}) scale(${scale})`}>
        {selected && (
          <rect
            x={-38}
            y={-12}
            width={52}
            height={22}
            rx={7}
            fill="none"
            stroke={meta.color}
            strokeWidth={1.2}
            opacity={0.9}
          />
        )}

        {/* platform cars with containers */}
        {Array.from({ length: cars }, (_, index) => {
          const offset = -12 - index * 10.8;
          const cargo = index % 2 === 0 ? cargoBase : mixHex(cargoBase, theme.surface, 0.3);
          return (
            <g key={index} transform={`translate(${offset} 0)`}>
              {/* flatcar bed */}
              <rect
                x={-5.2}
                y={-1}
                width={10.4}
                height={8.6}
                rx={1.2}
                fill="#1b2738"
                stroke="#0a1220"
                strokeWidth={0.7}
              />
              <rect x={-5.2} y={-1.8} width={10.4} height={2.4} rx={1} fill="#2b3a51" />
              {/* container: side + roof */}
              <rect
                x={-4.4}
                y={-9}
                width={8.8}
                height={7.4}
                rx={0.9}
                fill={mixHex(cargo, '#000000', 0.45)}
                stroke="#050c17"
                strokeWidth={0.6}
              />
              <rect
                x={-4.4}
                y={-10.6}
                width={8.8}
                height={2.2}
                rx={0.7}
                fill={mixHex(cargo, '#ffffff', 0.16)}
              />
              <g stroke={mixHex(cargo, '#000000', 0.15)} strokeWidth={0.5} opacity={0.8}>
                <line x1={-2.4} y1={-8.6} x2={-2.4} y2={-2} />
                <line x1={0} y1={-8.6} x2={0} y2={-2} />
                <line x1={2.4} y1={-8.6} x2={2.4} y2={-2} />
              </g>
              <circle
                cx={-3.2}
                cy={7.6}
                r={1.4}
                fill="#0a1220"
                stroke="#243349"
                strokeWidth={0.5}
              />
              <circle cx={3.2} cy={7.6} r={1.4} fill="#0a1220" stroke="#243349" strokeWidth={0.5} />
            </g>
          );
        })}

        {/* locomotive: long hood at the rear, cab at the front */}
        <g>
          <rect
            x={-11}
            y={-3.8}
            width={15}
            height={10.8}
            rx={1.8}
            fill={mixHex(meta.color, '#000000', 0.5)}
            stroke="#050c17"
            strokeWidth={0.7}
          />
          <rect
            x={-11}
            y={-5}
            width={15}
            height={2.2}
            rx={1}
            fill={mixHex(meta.color, '#ffffff', 0.12)}
          />
          <rect
            x={-9.6}
            y={-1.8}
            width={6.4}
            height={3.4}
            rx={0.8}
            fill={theme.background}
            opacity={0.45}
          />
          {/* cab */}
          <rect
            x={3}
            y={-7.4}
            width={8.4}
            height={14.2}
            rx={1.6}
            fill={mixHex(meta.color, '#000000', 0.28)}
            stroke="#050c17"
            strokeWidth={0.7}
          />
          <rect
            x={3}
            y={-9.2}
            width={8.4}
            height={2.6}
            rx={1}
            fill={mixHex(meta.color, '#ffffff', 0.24)}
          />
          <polygon points="7.4,-6 11,-4.4 11,1.4 7.4,2.6" fill="#0a1626" opacity={0.85} />
          <polygon points="4.2,-6 6.6,-5 6.6,2.2 4.2,2.8" fill="#0a1626" opacity={0.6} />
          {/* headlight + buffer beam */}
          <rect
            x={11}
            y={-1.4}
            width={1.6}
            height={3.4}
            rx={0.6}
            fill={theme.textPrimary}
            opacity={0.9}
          />
          <rect x={11.4} y={2.4} width={1.8} height={3} rx={0.5} fill={meta.color} opacity={0.7} />
          {/* pantograph */}
          <g stroke="#93a4ba" strokeWidth={0.7} fill="none" opacity={0.85}>
            <line x1={-6.4} y1={-5.2} x2={-4.2} y2={-9.4} />
            <line x1={-4.2} y1={-9.4} x2={-1.6} y2={-5.2} />
            <line x1={-5.8} y1={-9.4} x2={-2.2} y2={-9.4} />
          </g>
          {/* bogies */}
          <rect x={-9.2} y={7} width={6} height={3} rx={1} fill="#141d2a" />
          <rect x={2.6} y={7} width={6.6} height={3} rx={1} fill="#141d2a" />
          {[-8, -5.6, 4.2, 7].map((wheel) => (
            <circle
              key={wheel}
              cx={wheel}
              cy={10.2}
              r={1.5}
              fill="#0a1220"
              stroke="#243349"
              strokeWidth={0.5}
            />
          ))}
        </g>
      </g>

      {isWaiting && (
        <circle
          cx={0}
          cy={-ELEVATION - 11 * scale}
          r={2.6}
          fill={theme.warning}
          className="ft-worker"
        />
      )}

      {(selected || showLabel) && (
        <text
          x={0}
          y={docked ? 18 + labelOffset * 12 : -18}
          textAnchor="middle"
          fontSize={docked ? 8.6 : 9.4}
          fontWeight={700}
          fill={meta.color}
          stroke="#04080f"
          strokeWidth={2.4}
          paintOrder="stroke"
          style={{ letterSpacing: '0.04em' }}
        >
          {execution.id}
        </text>
      )}
    </g>
  );
}
