import { useEffect, memo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { executionStatusMeta, stageStatusMeta, theme } from '../../config/theme';
import { EVENT_LABELS } from '../../domain/events';
import { formatDuration, formatEventClock } from '../../utils/metrics';
import { useReducedMotion } from '../../hooks';
import { useEventStore } from '../../stores/eventStore';
import { useExecutionStore } from '../../stores/executionStore';
import { useSimulationStore } from '../../stores/simulationStore';
import { useUiStore } from '../../stores/uiStore';
import { useWorkflowStore } from '../../stores/workflowStore';

function StageRow({
  label,
  status,
  attempts,
}: {
  label: string;
  status: keyof typeof stageStatusMeta;
  attempts: number;
}) {
  const meta = stageStatusMeta[status];
  return (
    <li className="flex items-center justify-between gap-2 rounded border border-slate-800/70 bg-slate-900/30 px-2 py-1">
      <span className="flex min-w-0 items-center gap-1.5">
        <span aria-hidden="true" style={{ color: meta.color }} className="text-[10px]">
          {meta.glyph}
        </span>
        <span className="truncate text-[11px] text-slate-300">{label}</span>
      </span>
      <span
        className="shrink-0 text-[9.5px] uppercase tracking-[0.08em]"
        style={{ color: meta.color }}
      >
        {meta.label}
        {attempts > 1 ? ` · ${attempts}×` : ''}
      </span>
    </li>
  );
}

function ExecutionDetailsDrawerComponent() {
  const selectedExecutionId = useUiStore((state) => state.selectedExecutionId);
  const detailsOpen = useUiStore((state) => state.detailsOpen);
  const closeDetails = useUiStore((state) => state.closeDetails);
  const setFilter = useUiStore((state) => state.setFilter);
  const executions = useExecutionStore((state) => state.executions);
  const approvals = useExecutionStore((state) => state.approvals);
  const events = useEventStore((state) => state.events);
  const workflow = useWorkflowStore((state) => state.workflow);
  const simSeconds = useSimulationStore((state) => Math.floor(state.simTime / 1000));
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeDetails();
    };
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, [closeDetails]);

  const execution = executions.find((item) => item.id === selectedExecutionId);
  const meta = execution ? executionStatusMeta[execution.status] : undefined;
  const elapsed = execution
    ? (execution.completedAt ?? simSeconds * 1000) - (execution.startedAt ?? execution.createdAt)
    : 0;
  const approval = execution
    ? approvals.find((request) => request.executionId === execution.id)
    : undefined;
  const executionEvents = execution
    ? events
        .filter((event) => event.executionId === execution.id)
        .slice(-14)
        .reverse()
    : [];

  const completedStages = execution
    ? workflow.nodes.filter((node) => execution.stageStates[node.id]?.status === 'passed')
    : [];
  const failedStages = execution
    ? workflow.nodes.filter((node) => execution.stageStates[node.id]?.status === 'failed')
    : [];
  const pendingStages = execution
    ? workflow.nodes.filter((node) => {
        const stage = execution.stageStates[node.id];
        return !stage || stage.status === 'pending' || stage.status === 'queued';
      })
    : [];

  return (
    <AnimatePresence>
      {detailsOpen && execution && (
        <>
          <motion.div
            className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[1px] lg:hidden"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closeDetails}
            aria-hidden="true"
          />
          <motion.aside
            role="dialog"
            aria-label={`Execution details for ${execution.id}`}
            className="fixed right-0 top-0 z-50 flex h-full w-full max-w-[430px] flex-col border-l border-slate-700/70 bg-[#060d19] shadow-2xl shadow-black/50"
            initial={{ x: reducedMotion ? 0 : 48, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: reducedMotion ? 0 : 48, opacity: 0 }}
            transition={{ duration: reducedMotion ? 0 : 0.22, ease: 'easeOut' }}
          >
            <header className="flex items-start justify-between gap-3 border-b border-slate-800/70 px-4 py-3">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-mono text-[14px] font-semibold text-slate-100">
                    {execution.id}
                  </h2>
                  <span
                    className="rounded px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.1em]"
                    style={{
                      color: meta?.color,
                      backgroundColor: `${meta?.color}1f`,
                      border: `1px solid ${meta?.color}55`,
                    }}
                  >
                    {meta?.glyph} {meta?.label}
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-snug text-slate-400">
                  {execution.metadata.title}
                </p>
              </div>
              <button
                type="button"
                onClick={closeDetails}
                className="rounded border border-slate-700 px-2 py-1 text-[11px] text-slate-400 hover:border-slate-500 hover:text-slate-100"
                aria-label="Close execution details"
              >
                ✕
              </button>
            </header>

            <div className="flex-1 space-y-4 overflow-y-auto px-4 py-3">
              <dl className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="rounded border border-slate-800/80 bg-slate-900/30 px-2 py-1.5">
                  <dt className="text-[9px] uppercase tracking-[0.12em] text-slate-500">
                    Workflow
                  </dt>
                  <dd className="text-slate-200">{workflow.name}</dd>
                </div>
                <div className="rounded border border-slate-800/80 bg-slate-900/30 px-2 py-1.5">
                  <dt className="text-[9px] uppercase tracking-[0.12em] text-slate-500">
                    Current stage
                  </dt>
                  <dd className="text-slate-200">
                    {workflow.nodes.find((node) => node.id === execution.currentStageId)?.label ??
                      '—'}
                  </dd>
                </div>
                <div className="rounded border border-slate-800/80 bg-slate-900/30 px-2 py-1.5">
                  <dt className="text-[9px] uppercase tracking-[0.12em] text-slate-500">Elapsed</dt>
                  <dd className="font-mono text-slate-200">{formatDuration(elapsed)}</dd>
                </div>
                <div className="rounded border border-slate-800/80 bg-slate-900/30 px-2 py-1.5">
                  <dt className="text-[9px] uppercase tracking-[0.12em] text-slate-500">Retries</dt>
                  <dd className="font-mono text-slate-200">{execution.retries}</dd>
                </div>
                <div className="rounded border border-slate-800/80 bg-slate-900/30 px-2 py-1.5">
                  <dt className="text-[9px] uppercase tracking-[0.12em] text-slate-500">Branch</dt>
                  <dd className="truncate font-mono text-[10.5px] text-slate-300">
                    {execution.metadata.branch ?? '—'}
                  </dd>
                </div>
                <div className="rounded border border-slate-800/80 bg-slate-900/30 px-2 py-1.5">
                  <dt className="text-[9px] uppercase tracking-[0.12em] text-slate-500">Commit</dt>
                  <dd className="truncate font-mono text-[10.5px] text-slate-300">
                    {execution.metadata.commitSha ?? '—'}
                  </dd>
                </div>
                <div className="rounded border border-slate-800/80 bg-slate-900/30 px-2 py-1.5">
                  <dt className="text-[9px] uppercase tracking-[0.12em] text-slate-500">Author</dt>
                  <dd className="text-slate-200">{execution.metadata.author ?? '—'}</dd>
                </div>
                <div className="rounded border border-slate-800/80 bg-slate-900/30 px-2 py-1.5">
                  <dt className="text-[9px] uppercase tracking-[0.12em] text-slate-500">
                    Scenario
                  </dt>
                  <dd className="text-slate-300">{execution.scenarioId ?? '—'}</dd>
                </div>
              </dl>

              <section aria-label="Approval status">
                <h3 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                  Human approval
                </h3>
                <div className="mt-1 rounded border border-slate-800/80 bg-slate-900/30 px-2 py-1.5 text-[11px]">
                  {approval ? (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-300">
                        {approval.status === 'pending'
                          ? 'Pending decision'
                          : approval.status.replace('_', ' ')}
                        {approval.comment ? ` — “${approval.comment}”` : ''}
                      </span>
                      <span className="font-mono text-[9.5px] text-slate-500">{approval.id}</span>
                    </div>
                  ) : (
                    <span className="text-slate-500">Not required for this execution yet.</span>
                  )}
                </div>
              </section>

              <section aria-label="Stage progress">
                <h3 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                  Stage progress
                </h3>
                <div className="mt-1 space-y-1.5">
                  {completedStages.length > 0 && (
                    <div>
                      <p className="mb-1 text-[9px] uppercase tracking-[0.12em] text-emerald-400/80">
                        Completed
                      </p>
                      <ul className="space-y-1">
                        {completedStages.map((node) => (
                          <StageRow
                            key={node.id}
                            label={node.label}
                            status="passed"
                            attempts={execution.stageStates[node.id]?.attempts ?? 1}
                          />
                        ))}
                      </ul>
                    </div>
                  )}
                  {failedStages.length > 0 && (
                    <div>
                      <p className="mb-1 text-[9px] uppercase tracking-[0.12em] text-rose-400/80">
                        Failed
                      </p>
                      <ul className="space-y-1">
                        {failedStages.map((node) => (
                          <StageRow
                            key={node.id}
                            label={node.label}
                            status="failed"
                            attempts={execution.stageStates[node.id]?.attempts ?? 1}
                          />
                        ))}
                      </ul>
                    </div>
                  )}
                  {pendingStages.length > 0 && (
                    <div>
                      <p className="mb-1 text-[9px] uppercase tracking-[0.12em] text-slate-500">
                        Pending
                      </p>
                      <ul className="space-y-1">
                        {pendingStages.map((node) => (
                          <StageRow
                            key={node.id}
                            label={node.label}
                            status="pending"
                            attempts={execution.stageStates[node.id]?.attempts ?? 0}
                          />
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </section>

              <section aria-label="Execution event timeline">
                <div className="flex items-center justify-between">
                  <h3 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                    Timeline
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setFilter('executionId', execution.id);
                      closeDetails();
                    }}
                    className="text-[9.5px] text-cyan-400/80 underline-offset-2 hover:text-cyan-200 hover:underline"
                  >
                    Filter feed
                  </button>
                </div>
                <ol className="mt-1 space-y-1">
                  {executionEvents.map((event) => (
                    <li
                      key={event.id}
                      className="flex gap-2 rounded px-1 py-1 hover:bg-slate-900/40"
                    >
                      <span className="mt-0.5 font-mono text-[9px] text-slate-600">
                        {formatEventClock(event.timestamp)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[10.5px] leading-snug text-slate-300">
                          {event.summary}
                        </span>
                        <span className="text-[9px] text-slate-600">
                          {EVENT_LABELS[event.type]}
                        </span>
                      </span>
                    </li>
                  ))}
                </ol>
              </section>
            </div>

            <footer className="border-t border-slate-800/70 px-4 py-2 text-[9.5px] text-slate-600">
              <span style={{ color: theme.accent }}>●</span> Details derive from emitted domain
              events — no renderer-only state.
            </footer>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}

export const ExecutionDetailsDrawer = memo(ExecutionDetailsDrawerComponent);
