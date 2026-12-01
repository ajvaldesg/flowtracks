import { memo } from 'react';
import { theme } from '../../config/theme';
import { mixHex } from './color';
import type { IsoRoute } from './isometric';

export interface TrackProps {
  geometry: IsoRoute;
  active: boolean;
  activeColor?: string;
  reducedMotion?: boolean;
  /** True when the source district has more than one forward route (a real switch). */
  junction?: boolean;
}

const RECOVERY_CONDITIONS = ['failure', 'retry', 'rejected', 'changes_requested'];

/**
 * A projected route: ballast bed, sleepers and two parallel rails sampled along
 * the cubic Bézier, plus direction arrow and the active-run highlight.
 */
function TrackComponent({
  geometry,
  active,
  activeColor = theme.accent,
  reducedMotion,
}: TrackProps) {
  const isRecovery = RECOVERY_CONDITIONS.includes(geometry.condition);
  const railColor = isRecovery ? mixHex(theme.danger, theme.background, 0.25) : '#63799a';
  const sleeperColor = isRecovery ? mixHex(theme.danger, theme.background, 0.62) : '#2b3d56';
  const idleOpacity = isRecovery ? 0.3 : 0.88;
  const opacity = active ? 1 : idleOpacity;
  const arrowColor = active
    ? activeColor
    : isRecovery
      ? mixHex(theme.danger, '#000000', 0.3)
      : '#31465f';

  return (
    <g data-route={geometry.routeId} data-recovery={isRecovery || undefined}>
      <path
        d={geometry.path}
        fill="none"
        stroke="#0a1220"
        strokeWidth={13}
        strokeLinecap="round"
        opacity={0.55}
      />
      <path
        d={geometry.sleepers}
        fill="none"
        stroke={sleeperColor}
        strokeWidth={2.2}
        strokeLinecap="round"
        opacity={active ? 0.9 : isRecovery ? 0.3 : 0.7}
      />
      <path
        d={geometry.rails[0]}
        fill="none"
        stroke={railColor}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={isRecovery ? '4 4' : undefined}
        opacity={opacity}
      />
      <path
        d={geometry.rails[1]}
        fill="none"
        stroke={railColor}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={isRecovery ? '4 4' : undefined}
        opacity={opacity}
      />
      <g
        transform={`translate(${geometry.p3.x} ${geometry.p3.y}) rotate(${geometry.endAngle})`}
        aria-hidden="true"
      >
        <polygon
          points="-2,-4.2 6.4,0 -2,4.2"
          fill={arrowColor}
          opacity={active ? 0.95 : isRecovery ? 0.4 : 0.85}
        />
      </g>
      {active && (
        <>
          <path
            d={geometry.path}
            fill="none"
            stroke={activeColor}
            strokeWidth={9}
            strokeLinecap="round"
            opacity={0.12}
          />
          <path
            d={geometry.path}
            fill="none"
            stroke={activeColor}
            strokeWidth={2.4}
            strokeLinecap="round"
            opacity={0.95}
            className={reducedMotion ? undefined : 'ft-track-active'}
          />
        </>
      )}
    </g>
  );
}

export const Track = memo(TrackComponent);
