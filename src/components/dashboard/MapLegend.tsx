import { memo } from 'react';
import { theme } from '../../config/theme';
import { useUiStore } from '../../stores/uiStore';

const LEGEND = [
  { label: 'Active', color: theme.accent, glyph: '●' },
  { label: 'Passed', color: theme.success, glyph: '✓' },
  { label: 'Waiting', color: theme.warning, glyph: '▲' },
  { label: 'Failed / return track', color: theme.danger, glyph: '✕' },
  { label: 'Queued', color: theme.queued, glyph: '◆' },
];

function MapLegendComponent() {
  const selectedStageId = useUiStore((state) => state.selectedStageId);
  const selectStage = useUiStore((state) => state.selectStage);

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-slate-800/60 bg-[#050b16]/85 px-4 py-2 backdrop-blur">
      {LEGEND.map((item) => (
        <span
          key={item.label}
          className="flex items-center gap-1.5 text-[10.5px] font-medium text-slate-300"
          aria-label={`${item.label} status`}
        >
          <span style={{ color: item.color }} aria-hidden="true">
            {item.glyph}
          </span>
          {item.label}
        </span>
      ))}
      {selectedStageId && (
        <button
          type="button"
          onClick={() => selectStage(undefined)}
          className="pointer-events-auto text-[10px] text-slate-500 underline-offset-2 hover:text-slate-300 hover:underline"
        >
          Clear station selection
        </button>
      )}
      <span className="pointer-events-none ml-auto hidden text-[9.5px] uppercase tracking-[0.14em] text-slate-600 sm:inline">
        scroll or drag to pan
      </span>
      <span className="pointer-events-none text-[9.5px] uppercase tracking-[0.14em] text-slate-600">
        synthetic demo data
      </span>
    </div>
  );
}

export const MapLegend = memo(MapLegendComponent);
