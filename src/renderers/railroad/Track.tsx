import { theme } from '../../config/theme';
import type { RouteGeometry } from './railroadLayout';

export interface TrackProps {
  geometry: RouteGeometry;
  active: boolean;
  activeColor?: string;
  reducedMotion?: boolean;
}

export function Track({ geometry, active, activeColor = theme.accent, reducedMotion }: TrackProps) {
  const isRecovery = ['failure', 'retry', 'rejected', 'changes_requested'].includes(
    geometry.condition,
  );
  const angle =
    (Math.atan2(geometry.p3.y - geometry.p2.y, geometry.p3.x - geometry.p2.x) * 180) / Math.PI;
  const arrowColor = isRecovery ? '#5d3a50' : '#31465f';

  return (
    <g data-route={geometry.routeId}>
      <path d={geometry.path} fill="none" stroke="#0b1526" strokeWidth={9} strokeLinecap="round" />
      <path
        d={geometry.path}
        fill="none"
        stroke={isRecovery ? '#4a2b3f' : '#26374f'}
        strokeWidth={isRecovery ? 2.6 : 3}
        strokeDasharray={isRecovery ? '7 7' : undefined}
        strokeLinecap="round"
        opacity={isRecovery && !active ? 0.32 : 1}
      />
      <g
        transform={`translate(${geometry.p3.x} ${geometry.p3.y}) rotate(${angle})`}
        aria-hidden="true"
      >
        <polygon
          points="-2,-4.2 6.4,0 -2,4.2"
          fill={active ? activeColor : arrowColor}
          opacity={isRecovery && !active ? 0.4 : 0.9}
        />
      </g>
      {active && (
        <path
          d={geometry.path}
          fill="none"
          stroke={activeColor}
          strokeWidth={2.8}
          strokeLinecap="round"
          opacity={0.9}
          className={reducedMotion ? undefined : 'ft-track-active'}
        />
      )}
    </g>
  );
}
