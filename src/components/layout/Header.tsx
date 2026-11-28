import { useMemo, memo } from 'react';
import { ENVIRONMENTS, SPEEDS, theme } from '../../config/theme';
import { scenarios } from '../../engine/scenarios';
import { formatDuration } from '../../utils/metrics';
import { useWallClock } from '../../hooks';
import { useExecutionStore } from '../../stores/executionStore';
import { useSimulationStore } from '../../stores/simulationStore';
import { useUiStore } from '../../stores/uiStore';

function Brand() {
  return (
    <div className="flex items-center gap-3">
      <svg width="38" height="38" viewBox="0 0 40 40" aria-hidden="true">
        <rect x="1" y="1" width="38" height="38" rx="10" fill="#0a1424" stroke={theme.border} />
        <path
          d="M8 27 L18 27 Q22 27 24 22 L27 14"
          fill="none"
          stroke={theme.accent}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path
          d="M8 33 L20 33 Q26 33 29 25"
          fill="none"
          stroke={theme.success}
          strokeWidth="1.6"
          strokeLinecap="round"
          opacity="0.75"
        />
        <circle cx="18" cy="27" r="2.4" fill={theme.accent} />
        <circle cx="27" cy="14" r="2.4" fill={theme.success} />
        <circle cx="8" cy="27" r="1.8" fill={theme.queued} />
      </svg>
      <div className="leading-tight">
        <div className="flex items-baseline gap-2">
          <h1 className="text-[17px] font-semibold tracking-tight text-slate-100">FlowTracks</h1>
          <span className="rounded border border-slate-700/70 px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-[0.16em] text-slate-400">
            Visual Ops
          </span>
        </div>
        <p className="text-[11px] text-slate-500">
          Live map for software delivery &amp; AI workflows
        </p>
      </div>
    </div>
  );
}

function StatusPill() {
  const running = useSimulationStore((state) => state.running);
  const simSeconds = useSimulationStore((state) => Math.floor(state.simTime / 1000));
  return (
    <div
      className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium ${
        running
          ? 'border-cyan-500/30 bg-cyan-500/10 text-cyan-200'
          : 'border-amber-500/30 bg-amber-500/10 text-amber-200'
      }`}
      role="status"
      aria-live="polite"
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${running ? 'bg-cyan-300 ft-worker' : 'bg-amber-300'}`}
        aria-hidden="true"
      />
      {running ? 'Simulation running' : 'Simulation paused'}
      <span className="font-mono text-[10px] text-slate-400">
        {formatDuration(simSeconds * 1000)}
      </span>
    </div>
  );
}

function HeaderComponent() {
  const wallClock = useWallClock();
  const running = useSimulationStore((state) => state.running);
  const speed = useSimulationStore((state) => state.speed);
  const scenarioId = useSimulationStore((state) => state.scenarioId);
  const toggleRunning = useSimulationStore((state) => state.toggleRunning);
  const setSpeed = useSimulationStore((state) => state.setSpeed);
  const launchScenario = useSimulationStore((state) => state.launchScenario);
  const resetSimulation = useSimulationStore((state) => state.resetSimulation);

  const environment = useUiStore((state) => state.environment);
  const setEnvironment = useUiStore((state) => state.setEnvironment);
  const setHistoryOpen = useUiStore((state) => state.setHistoryOpen);

  const executions = useExecutionStore((state) => state.executions);
  const historyCount = useMemo(
    () =>
      executions.filter((execution) =>
        ['completed', 'failed', 'cancelled'].includes(execution.status),
      ).length,
    [executions],
  );

  const dateLabel = wallClock.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: '2-digit',
  });
  const timeLabel = wallClock.toLocaleTimeString('en-US', { hour12: false });

  return (
    <header className="border-b border-slate-800/70 bg-[#050a14]/85 backdrop-blur">
      <div className="mx-auto flex max-w-[1800px] flex-wrap items-center gap-x-5 gap-y-3 px-4 py-3">
        <Brand />

        <div className="ml-auto flex flex-wrap items-center gap-2">
          <div
            className="hidden flex-col items-end pr-2 text-right sm:flex"
            aria-label="Current date and time"
          >
            <span className="font-mono text-[13px] text-slate-200">{timeLabel}</span>
            <span className="text-[10px] uppercase tracking-[0.14em] text-slate-500">
              {dateLabel}
            </span>
          </div>

          <StatusPill />

          <label className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.12em] text-slate-500">
            <span className="sr-only">Environment</span>
            <select
              value={environment}
              onChange={(event) =>
                setEnvironment(event.target.value as (typeof ENVIRONMENTS)[number])
              }
              className="min-h-8 rounded-md border border-slate-700/80 bg-[#0a1424] px-2 py-1.5 text-[11px] font-medium normal-case tracking-normal text-slate-200 outline-none focus:border-cyan-500/60"
              aria-label="Environment"
            >
              {ENVIRONMENTS.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.12em] text-slate-500">
            <span className="sr-only">Scenario</span>
            <select
              value={scenarioId}
              onChange={(event) => launchScenario(event.target.value)}
              title={scenarios.find((scenario) => scenario.id === scenarioId)?.name}
              className="min-h-8 max-w-[150px] rounded-md border border-slate-700/80 bg-[#0a1424] px-2 py-1.5 text-[11px] font-medium normal-case tracking-normal text-slate-200 outline-none focus:border-cyan-500/60 sm:max-w-[190px]"
              aria-label="Simulation scenario"
            >
              {scenarios.map((scenario) => (
                <option key={scenario.id} value={scenario.id}>
                  {scenario.name}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            onClick={toggleRunning}
            aria-pressed={!running}
            className="min-h-8 rounded-md border border-slate-700/80 bg-[#0a1424] px-2.5 py-2 text-[11px] font-semibold text-slate-200 transition hover:border-cyan-500/50 hover:text-cyan-200"
          >
            {running ? '❚❚ Pause' : '▶ Resume'}
          </button>

          <div
            className="flex items-center overflow-hidden rounded-md border border-slate-700/80"
            role="group"
            aria-label="Simulation speed"
          >
            {SPEEDS.map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setSpeed(value)}
                aria-pressed={speed === value}
                className={`min-h-8 min-w-8 px-2 py-2 text-[10px] font-mono transition ${
                  speed === value
                    ? 'bg-cyan-500/15 text-cyan-200'
                    : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
                }`}
              >
                {value}x
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => launchScenario(scenarioId)}
            title="Replay this scenario from the beginning with the same deterministic seed"
            className="min-h-8 rounded-md border border-slate-700/80 bg-[#0a1424] px-2.5 py-1.5 text-[11px] font-medium text-slate-300 transition hover:border-cyan-500/40 hover:text-cyan-200"
          >
            ↻ Replay
          </button>

          <button
            type="button"
            onClick={() => setHistoryOpen(true)}
            className="rounded-md border border-slate-700/80 bg-[#0a1424] px-2.5 py-1.5 text-[11px] font-medium text-slate-300 transition hover:border-slate-500 hover:text-slate-100"
          >
            History
            <span className="ml-1.5 rounded bg-slate-800 px-1 text-[10px] font-mono text-slate-400">
              {historyCount}
            </span>
          </button>

          <button
            type="button"
            onClick={resetSimulation}
            className="rounded-md border border-slate-700/80 bg-[#0a1424] px-2.5 py-1.5 text-[11px] font-medium text-slate-400 transition hover:border-rose-500/40 hover:text-rose-200"
            aria-label="Reset simulation"
          >
            ↺
          </button>
        </div>
      </div>
    </header>
  );
}

export const Header = memo(HeaderComponent);
