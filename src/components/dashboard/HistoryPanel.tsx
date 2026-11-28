import { useEffect, memo } from 'react';
import { executionStatusMeta, theme } from '../../config/theme';
import { formatDuration } from '../../utils/metrics';
import { useExecutionStore } from '../../stores/executionStore';
import { useUiStore } from '../../stores/uiStore';

function HistoryPanelComponent() {
  const historyOpen = useUiStore((state) => state.historyOpen);
  const setHistoryOpen = useUiStore((state) => state.setHistoryOpen);
  const selectExecution = useUiStore((state) => state.selectExecution);
  const executions = useExecutionStore((state) => state.executions);

  useEffect(() => {
    if (!historyOpen) return;
    const listener = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setHistoryOpen(false);
    };
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, [historyOpen, setHistoryOpen]);

  if (!historyOpen) return null;

  const history = executions
    .filter((execution) => ['completed', 'failed', 'cancelled'].includes(execution.status))
    .sort((a, b) => (b.completedAt ?? b.createdAt) - (a.completedAt ?? a.createdAt));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Execution history"
        className="flex max-h-[80vh] w-full max-w-[560px] flex-col overflow-hidden rounded-2xl border border-slate-700/80 bg-[#060d19] shadow-2xl"
      >
        <header className="flex items-center justify-between border-b border-slate-800/70 px-4 py-3">
          <div>
            <h2 className="text-[13px] font-semibold text-slate-100">Execution history</h2>
            <p className="text-[10.5px] text-slate-500">
              Completed and failed executions in the current run · {history.length} entries
            </p>
          </div>
          <button
            type="button"
            onClick={() => setHistoryOpen(false)}
            className="rounded border border-slate-700 px-2 py-1 text-[11px] text-slate-400 hover:border-slate-500 hover:text-slate-100"
            aria-label="Close history"
          >
            ✕
          </button>
        </header>

        <div className="overflow-y-auto p-2">
          {history.length === 0 && (
            <p className="px-3 py-8 text-center text-[11px] text-slate-500">
              No executions have finished yet. Trains remain visible on the map for a few seconds
              after arrival, then they move into this history.
            </p>
          )}
          {history.map((execution) => {
            const meta = executionStatusMeta[execution.status];
            const duration = (execution.completedAt ?? execution.createdAt) - execution.createdAt;
            return (
              <button
                key={execution.id}
                type="button"
                onClick={() => {
                  selectExecution(execution.id);
                  setHistoryOpen(false);
                }}
                className="flex w-full items-center gap-3 rounded-lg border border-transparent px-2.5 py-2 text-left transition hover:border-slate-700 hover:bg-slate-900/50"
              >
                <span
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px]"
                  style={{ color: meta.color, backgroundColor: `${meta.color}18` }}
                  aria-hidden="true"
                >
                  {meta.glyph}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="font-mono text-[11px] font-semibold text-slate-200">
                      {execution.id}
                    </span>
                    <span
                      className="text-[9.5px] uppercase tracking-[0.1em]"
                      style={{ color: meta.color }}
                    >
                      {meta.label}
                    </span>
                  </span>
                  <span className="block truncate text-[10.5px] text-slate-500">
                    {execution.metadata.title}
                  </span>
                </span>
                <span className="shrink-0 font-mono text-[10px] text-slate-500">
                  {formatDuration(duration)}
                </span>
              </button>
            );
          })}
        </div>

        <footer className="border-t border-slate-800/70 px-4 py-2 text-[9.5px] text-slate-600">
          <span style={{ color: theme.warning }}>▲</span> Synthetic demo data · no persistence
        </footer>
      </section>
    </div>
  );
}

export const HistoryPanel = memo(HistoryPanelComponent);
