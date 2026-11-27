import { theme } from '../../config/theme';

export function WorkerActivity({ x, y, count }: { x: number; y: number; count: number }) {
  if (count <= 0) return null;
  return (
    <g transform={`translate(${x} ${y})`} aria-hidden="true" opacity={0.85}>
      <circle r={10} fill={theme.accent} opacity={0.08} />
      {Array.from({ length: Math.min(count, 3) }, (_, index) => (
        <circle
          key={index}
          cx={0}
          cy={0}
          r={2.2}
          fill={theme.accent}
          className="ft-worker"
          style={{ animationDelay: `${index * 200}ms` }}
        />
      ))}
    </g>
  );
}
