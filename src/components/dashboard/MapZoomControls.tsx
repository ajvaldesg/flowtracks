import { memo } from 'react';
import { useUiStore } from '../../stores/uiStore';

function MapZoomControlsComponent() {
  const mapZoom = useUiStore((state) => state.mapZoom);
  const setMapZoom = useUiStore((state) => state.setMapZoom);

  return (
    <div
      className="absolute right-3 top-3 z-10 flex items-center gap-0.5 rounded-lg border border-slate-700/80 bg-[#071020]/95 p-0.5 shadow-lg backdrop-blur"
      role="group"
      aria-label="Map zoom"
    >
      <button
        type="button"
        onClick={() => setMapZoom(mapZoom - 0.25)}
        disabled={mapZoom <= 1}
        aria-label="Zoom out map"
        className="flex h-8 w-8 items-center justify-center rounded text-[14px] text-slate-300 transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-35"
      >
        −
      </button>
      <button
        type="button"
        onClick={() => setMapZoom(1)}
        aria-label="Reset map zoom to fit"
        title="Reset map zoom to fit"
        className="min-w-[46px] rounded px-1 text-[11px] font-mono text-slate-400 transition hover:bg-slate-800 hover:text-slate-200"
      >
        {Math.round(mapZoom * 100)}%
      </button>
      <button
        type="button"
        onClick={() => setMapZoom(mapZoom + 0.25)}
        disabled={mapZoom >= 2}
        aria-label="Zoom in map"
        className="flex h-8 w-8 items-center justify-center rounded text-[14px] text-slate-300 transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-35"
      >
        +
      </button>
    </div>
  );
}

export const MapZoomControls = memo(MapZoomControlsComponent);
