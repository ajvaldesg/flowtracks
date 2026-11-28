import { useMemo, useState, memo } from 'react';
import type { ApprovalDecision, ApprovalRequest } from '../../domain/approvals';
import type { WorkflowExecution } from '../../domain/execution';
import { formatDuration } from '../../utils/metrics';
import { useExecutionStore } from '../../stores/executionStore';
import { useSimulationStore } from '../../stores/simulationStore';

function ApprovalCard({
  request,
  execution,
  waitingSince,
}: {
  request: ApprovalRequest;
  execution: WorkflowExecution | undefined;
  waitingSince: number;
}) {
  const submitApproval = useSimulationStore((state) => state.submitApproval);
  const [comment, setComment] = useState('');

  const decide = (decision: ApprovalDecision) => {
    submitApproval(request.id, decision, comment.trim() || undefined);
    setComment('');
  };

  return (
    <article className="rounded-xl border border-amber-500/25 bg-amber-500/[0.06] p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-mono text-[11px] font-semibold text-amber-200">
            {request.executionId}
          </p>
          <p className="mt-0.5 truncate text-[11px] text-slate-200">
            {execution?.metadata.title ?? 'Release approval'}
          </p>
          <p className="mt-0.5 text-[10px] text-slate-500">
            {execution?.metadata.author ?? 'unknown author'} ·{' '}
            {execution?.metadata.branch ?? 'demo-branch'}
          </p>
        </div>
        <span className="shrink-0 rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-[0.1em] text-amber-200">
          ▲ {formatDuration(waitingSince)}
        </span>
      </div>

      <label className="mt-2 block">
        <span className="text-[9.5px] uppercase tracking-[0.12em] text-slate-500">
          Comment (optional)
        </span>
        <textarea
          value={comment}
          onChange={(event) => setComment(event.target.value)}
          rows={2}
          placeholder="Add an optional decision note…"
          className="mt-1 w-full resize-none rounded border border-slate-700/70 bg-[#0a1424] px-2 py-1.5 text-[11px] text-slate-200 placeholder:text-slate-600 outline-none focus:border-amber-500/60"
        />
      </label>

      <div className="mt-2 flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => decide('approved')}
          className="rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2 py-1 text-[10.5px] font-semibold text-emerald-200 transition hover:bg-emerald-500/25"
        >
          ✓ Approve
        </button>
        <button
          type="button"
          onClick={() => decide('changes_requested')}
          className="rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-[10.5px] font-semibold text-amber-200 transition hover:bg-amber-500/20"
        >
          ↺ Request changes
        </button>
        <button
          type="button"
          onClick={() => decide('rejected')}
          className="rounded-md border border-rose-500/40 bg-rose-500/10 px-2 py-1 text-[10.5px] font-semibold text-rose-200 transition hover:bg-rose-500/20"
        >
          ✕ Reject
        </button>
      </div>
    </article>
  );
}

function ApprovalPanelComponent() {
  const approvals = useExecutionStore((state) => state.approvals);
  const executions = useExecutionStore((state) => state.executions);
  const simSeconds = useSimulationStore((state) => Math.floor(state.simTime / 1000));

  const pending = useMemo(
    () => approvals.filter((request) => request.status === 'pending'),
    [approvals],
  );

  return (
    <section className="shrink-0 rounded-2xl border border-slate-800/80 bg-[#070f1c]/85">
      <header className="flex items-center justify-between border-b border-slate-800/70 px-3.5 py-2.5">
        <h2 className="text-[12px] font-semibold tracking-wide text-slate-100">Human decisions</h2>
        <span
          className={`rounded px-1.5 py-0.5 text-[9.5px] font-mono ${
            pending.length > 0 ? 'bg-amber-500/15 text-amber-200' : 'bg-slate-800/70 text-slate-500'
          }`}
        >
          {pending.length} pending
        </span>
      </header>

      <div className="max-h-[260px] space-y-2 overflow-y-auto p-2.5">
        {pending.length === 0 && (
          <div className="rounded-lg border border-dashed border-slate-800 px-3 py-4 text-center">
            <p className="text-[11px] text-slate-400">No pending human decisions.</p>
            <p className="mt-1 text-[10px] leading-relaxed text-slate-600">
              Executions pause at the Human Station when a release needs approval. Try the “Waiting
              for human approval” scenario.
            </p>
          </div>
        )}
        {pending.map((request) => (
          <ApprovalCard
            key={request.id}
            request={request}
            execution={executions.find((execution) => execution.id === request.executionId)}
            waitingSince={simSeconds * 1000 - request.requestedAt}
          />
        ))}
      </div>
    </section>
  );
}

export const ApprovalPanel = memo(ApprovalPanelComponent);
