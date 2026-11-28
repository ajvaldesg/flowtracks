import { useEffect, useMemo, useRef, memo } from 'react';
import { EVENT_GROUPS, EVENT_LABELS, type EventGroup } from '../../domain/events';
import type { ExecutionStatus } from '../../domain/execution';
import { executionStatusMeta, theme } from '../../config/theme';
import { formatEventClock } from '../../utils/metrics';
import { useEventStore } from '../../stores/eventStore';
import { useExecutionStore } from '../../stores/executionStore';
import { useUiStore } from '../../stores/uiStore';
import { useWorkflowStore } from '../../stores/workflowStore';

const STATUS_OPTIONS: Array<ExecutionStatus | 'all'> = [
  'all',
  'queued',
  'running',
  'waiting',
  'retrying',
  'failed',
  'completed',
];

function eventColor(type: string, status: ExecutionStatus): string {
  if (type.includes('failed') || type.includes('rejected')) return theme.danger;
  if (type.includes('approval') || type.includes('retrying') || status === 'waiting')
    return theme.warning;
  if (type.includes('completed') || type.includes('deployment')) return theme.success;
  if (type.includes('retry')) return theme.warning;
  if (type.includes('created') || type.includes('queued')) return theme.queued;
  return theme.accent;
}

function EventFeedComponent() {
  const events = useEventStore((state) => state.events);
  const executions = useExecutionStore((state) => state.executions);
  const workflow = useWorkflowStore((state) => state.workflow);
  const filters = useUiStore((state) => state.eventFilters);
  const setFilter = useUiStore((state) => state.setFilter);
  const autoScroll = useUiStore((state) => state.autoScroll);
  const setAutoScroll = useUiStore((state) => state.setAutoScroll);
  const selectExecution = useUiStore((state) => state.selectExecution);
  const resetFilters = useUiStore((state) => state.resetFilters);

  const listRef = useRef<HTMLDivElement>(null);

  const filtered = useMemo(
    () =>
      events.filter((event) => {
        if (filters.executionId !== 'all' && event.executionId !== filters.executionId)
          return false;
        if (filters.stageId !== 'all' && event.stageId !== filters.stageId) return false;
        if (filters.status !== 'all' && event.status !== filters.status) return false;
        if (filters.group !== 'all') {
          const type = event.type;
          const group: Exclude<EventGroup, 'all'> =
            type.startsWith('approval') || type === 'changes.requested'
              ? 'approval'
              : type.startsWith('deployment')
                ? 'deployment'
                : type.startsWith('stage')
                  ? 'stage'
                  : 'execution';
          if (group !== filters.group) return false;
        }
        return true;
      }),
    [events, filters],
  );

  const visibleEvents = useMemo(() => filtered.slice(-60), [filtered]);

  useEffect(() => {
    if (!autoScroll || !listRef.current) return;
    listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [visibleEvents.length, autoScroll]);

  const hasFilters =
    filters.executionId !== 'all' ||
    filters.stageId !== 'all' ||
    filters.status !== 'all' ||
    filters.group !== 'all';

  return (
    <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-800/80 bg-[#070f1c]/85">
      <header className="flex items-center justify-between gap-2 border-b border-slate-800/70 px-3.5 py-2.5">
        <div>
          <h2 className="text-[12px] font-semibold tracking-wide text-slate-100">Live activity</h2>
          <p className="text-[10px] text-slate-500">
            {filtered.length} event{filtered.length === 1 ? '' : 's'} · chronological
          </p>
        </div>
        <label className="flex items-center gap-1.5 text-[10px] text-slate-400">
          <input
            type="checkbox"
            checked={autoScroll}
            onChange={(event) => setAutoScroll(event.target.checked)}
            className="h-3 w-3 accent-cyan-400"
          />
          Auto-scroll
        </label>
      </header>

      <div className="space-y-2 border-b border-slate-800/70 px-3 py-2">
        <div className="flex flex-wrap gap-1" role="group" aria-label="Filter events by group">
          {EVENT_GROUPS.map((group) => (
            <button
              key={group}
              type="button"
              onClick={() => setFilter('group', group)}
              aria-pressed={filters.group === group}
              className={`rounded px-2 py-0.5 text-[10px] font-medium capitalize transition ${
                filters.group === group
                  ? 'bg-cyan-500/15 text-cyan-200'
                  : 'text-slate-500 hover:bg-slate-800/60 hover:text-slate-300'
              }`}
            >
              {group}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <select
            aria-label="Filter by execution"
            value={filters.executionId}
            onChange={(event) => setFilter('executionId', event.target.value)}
            className="col-span-2 min-w-0 rounded border border-slate-800 bg-[#0a1424] px-1.5 py-1 text-[10px] text-slate-300 outline-none focus:border-cyan-600/60"
          >
            <option value="all">All executions</option>
            {executions.map((execution) => (
              <option key={execution.id} value={execution.id}>
                {execution.id}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by stage"
            value={filters.stageId}
            onChange={(event) => setFilter('stageId', event.target.value)}
            className="min-w-0 rounded border border-slate-800 bg-[#0a1424] px-1.5 py-1 text-[10px] text-slate-300 outline-none focus:border-cyan-600/60"
          >
            <option value="all">All stages</option>
            {workflow.nodes.map((node) => (
              <option key={node.id} value={node.id}>
                {node.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by status"
            value={filters.status}
            onChange={(event) => setFilter('status', event.target.value as ExecutionStatus | 'all')}
            className="min-w-0 rounded border border-slate-800 bg-[#0a1424] px-1.5 py-1 text-[10px] text-slate-300 outline-none focus:border-cyan-600/60"
          >
            {STATUS_OPTIONS.map((status) => (
              <option key={status} value={status}>
                {status === 'all' ? 'All statuses' : executionStatusMeta[status].label}
              </option>
            ))}
          </select>
        </div>
        {hasFilters && (
          <button
            type="button"
            onClick={resetFilters}
            className="text-[10px] text-slate-500 underline-offset-2 hover:text-slate-300 hover:underline"
          >
            Clear filters
          </button>
        )}
      </div>

      <div
        ref={listRef}
        className="min-h-[160px] flex-1 space-y-1 overflow-y-auto px-2 py-2"
        role="log"
        aria-live="polite"
        aria-label="Workflow event feed"
      >
        {visibleEvents.length === 0 && (
          <p className="px-2 py-6 text-center text-[11px] text-slate-600">
            No events match the current filters.
          </p>
        )}
        {visibleEvents.map((event) => {
          const color = eventColor(event.type, event.status);
          return (
            <button
              key={event.id}
              type="button"
              onClick={() => selectExecution(event.executionId)}
              className="group flex w-full gap-2 rounded-md px-2 py-1.5 text-left transition hover:bg-slate-800/40"
            >
              <span className="mt-0.5 font-mono text-[9.5px] text-slate-600">
                {formatEventClock(event.timestamp)}
              </span>
              <span
                className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: color }}
                aria-hidden="true"
              />
              <span className="min-w-0 flex-1">
                <span className="block text-[11px] leading-snug text-slate-200">
                  {event.summary}
                </span>
                <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[9.5px] text-slate-500">
                  <span className="font-mono text-slate-400">{event.executionId}</span>
                  <span style={{ color }}>{EVENT_LABELS[event.type]}</span>
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export const EventFeed = memo(EventFeedComponent);
