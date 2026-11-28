import { useMemo, memo } from 'react';
import { executionStatusMeta, theme } from '../../config/theme';
import { useExecutionStore } from '../../stores/executionStore';
import { useSimulationStore } from '../../stores/simulationStore';
import { useUiStore } from '../../stores/uiStore';
import { useWorkflowStore } from '../../stores/workflowStore';
import { computeStageLoad, findBottleneck } from '../../utils/metrics';

function StationInspectorComponent() {
  const workflow = useWorkflowStore((state) => state.workflow);
  const executions = useExecutionStore((state) => state.executions);
  const selectedStageId = useUiStore((state) => state.selectedStageId);
  const selectStage = useUiStore((state) => state.selectStage);
  const selectExecution = useUiStore((state) => state.selectExecution);
  const simSeconds = useSimulationStore((state) => Math.floor(state.simTime / 1000));

  const node = workflow.nodes.find((item) => item.id === selectedStageId);

  const loads = useMemo(() => computeStageLoad(workflow, executions), [workflow, executions]);
  const bottleneck = useMemo(() => findBottleneck(workflow, executions), [workflow, executions]);

  if (!node) return null;
  const load = loads.find((item) => item.nodeId === node.id);

  return (
    <div className="absolute left-3 top-3 z-10 w-[240px] rounded-xl border border-slate-700/80 bg-[#071020]/95 p-3 shadow-xl shadow-black/40 backdrop-blur">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-[10px] uppercase tracking-[0.16em] text-slate-500">Station</div>
          <h3 className="text-[13px] font-semibold text-slate-100">{node.label}</h3>
        </div>
        <button
          type="button"
          onClick={() => selectStage(undefined)}
          className="text-slate-500 hover:text-slate-200"
          aria-label="Close station details"
        >
          ✕
        </button>
      </div>

      <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{node.description}</p>

      <dl className="mt-2 grid grid-cols-2 gap-1.5 text-[11px]">
        <div>
          <dt className="text-slate-600">Active</dt>
          <dd className="font-mono text-cyan-300">{load?.active ?? 0}</dd>
        </div>
        <div>
          <dt className="text-slate-600">Waiting</dt>
          <dd className="font-mono text-amber-300">{load?.waiting ?? 0}</dd>
        </div>
        <div>
          <dt className="text-slate-600">Visits</dt>
          <dd className="font-mono text-slate-300">{load?.totalVisits ?? 0}</dd>
        </div>
        <div>
          <dt className="text-slate-600">Type</dt>
          <dd className="text-slate-300">{node.type}</dd>
        </div>
      </dl>

      {bottleneck === node.id && (
        <div className="mt-2 rounded border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-[10px] text-amber-200">
          ⚠ Current bottleneck
        </div>
      )}

      <div className="mt-2 space-y-1">
        {executions
          .filter(
            (execution) =>
              execution.currentStageId === node.id || execution.transition?.to === node.id,
          )
          .slice(0, 4)
          .map((execution) => {
            const meta = executionStatusMeta[execution.status];
            return (
              <button
                key={execution.id}
                type="button"
                onClick={() => selectExecution(execution.id)}
                className="flex w-full items-center justify-between rounded border border-slate-800 bg-slate-900/40 px-2 py-1 text-left text-[10px] hover:border-slate-600"
              >
                <span className="font-mono text-slate-300">{execution.id}</span>
                <span style={{ color: meta.color }}>{meta.glyph}</span>
              </button>
            );
          })}
        {load && load.totalVisits === 0 && (
          <p className="text-[10px] text-slate-600">
            No executions have reached this station yet · t={simSeconds}s
          </p>
        )}
      </div>

      <div className="mt-2 flex items-center gap-1 text-[9px] text-slate-600">
        <span style={{ color: theme.textMuted }}>Live stage load</span>
        <span>·</span>
        <span>simulated</span>
      </div>
    </div>
  );
}

export const StationInspector = memo(StationInspectorComponent);
