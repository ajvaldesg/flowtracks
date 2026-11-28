import { memo } from 'react';
import { theme } from '../../config/theme';
import { formatDuration } from '../../utils/metrics';
import { useSimulationStore } from '../../stores/simulationStore';

interface MetricProps {
  label: string;
  value: string | number;
  hint?: string;
  color: string;
  glyph: string;
}

function Metric({ label, value, hint, color, glyph }: MetricProps) {
  return (
    <div className="rounded-xl border border-slate-800/80 bg-[#08101d]/80 px-3.5 py-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[9.5px] font-semibold uppercase tracking-[0.15em] text-slate-500">
          {label}
        </span>
        <span aria-hidden="true" style={{ color }} className="text-[11px]">
          {glyph}
        </span>
      </div>
      <div className="mt-1 flex items-baseline gap-1.5">
        <span className="font-mono text-[19px] font-semibold leading-none text-slate-100">
          {value}
        </span>
        {hint && <span className="text-[10px] text-slate-500">{hint}</span>}
      </div>
    </div>
  );
}

function MetricsBarComponent() {
  const stats = useSimulationStore((state) => state.stats);

  return (
    <section
      aria-label="Simulation metrics"
      className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-6"
    >
      <Metric
        label="In flight"
        value={stats.inFlight}
        color={theme.accent}
        glyph="●"
        hint="active"
      />
      <Metric label="Completed" value={stats.completed} color={theme.success} glyph="✓" />
      <Metric label="Failed" value={stats.failed} color={theme.danger} glyph="✕" />
      <Metric label="Waiting human" value={stats.waitingForHuman} color={theme.warning} glyph="▲" />
      <Metric
        label="Avg duration"
        value={formatDuration(stats.avgDurationMs)}
        color={theme.textSecondary}
        glyph="◷"
        hint="sim"
      />
      <Metric
        label="Events processed"
        value={stats.eventsProcessed}
        color={theme.queued}
        glyph="≡"
      />
    </section>
  );
}

export const MetricsBar = memo(MetricsBarComponent);
