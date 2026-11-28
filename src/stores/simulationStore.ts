import { create } from 'zustand';
import type { ApprovalDecision } from '../domain/approvals';
import { defaultScenarioId } from '../engine/scenarios';
import { SimulationEngine, type SimulationStats } from '../engine/simulationEngine';
import { useEventStore } from './eventStore';
import { useExecutionStore } from './executionStore';
import { useUiStore } from './uiStore';
import { useWorkflowStore } from './workflowStore';

const EMPTY_STATS: SimulationStats = {
  created: 0,
  inFlight: 0,
  completed: 0,
  failed: 0,
  waitingForHuman: 0,
  avgDurationMs: 0,
  eventsProcessed: 0,
};

let engine: SimulationEngine | null = null;

function getEngine(): SimulationEngine {
  if (!engine) {
    engine = new SimulationEngine(useWorkflowStore.getState().workflow, defaultScenarioId);
  }
  return engine;
}

interface SimulationStore {
  ready: boolean;
  simTime: number;
  running: boolean;
  speed: number;
  scenarioId: string;
  stats: SimulationStats;
  init: () => void;
  tick: (deltaMs: number) => void;
  toggleRunning: () => void;
  setSpeed: (speed: number) => void;
  launchScenario: (scenarioId: string) => void;
  resetSimulation: () => void;
  submitApproval: (requestId: string, decision: ApprovalDecision, comment?: string) => void;
  reloadWorkflow: () => void;
}

function syncFromEngine(force = false): void {
  const activeEngine = getEngine();
  const snapshot = activeEngine.getSnapshot();
  const eventCountChanged = useEventStore.getState().events.length !== snapshot.events.length;

  // Execution/event/approval snapshots only change when an event is emitted, so
  // avoid notifying every subscriber on each animation frame.
  if (force || eventCountChanged) {
    useExecutionStore.getState().setSnapshot(snapshot.executions, snapshot.approvals);
    useEventStore.getState().setEvents(snapshot.events);
  }

  useSimulationStore.setState((state) => ({
    ready: true,
    simTime: snapshot.simTime,
    running: snapshot.running,
    speed: snapshot.speed,
    scenarioId: snapshot.scenarioId,
    stats: force || eventCountChanged ? snapshot.stats : state.stats,
  }));
}

export const useSimulationStore = create<SimulationStore>((set, get) => ({
  ready: false,
  simTime: 0,
  running: true,
  speed: 1,
  scenarioId: defaultScenarioId,
  stats: EMPTY_STATS,

  init: () => {
    getEngine();
    syncFromEngine(true);
  },

  tick: (deltaMs) => {
    const activeEngine = getEngine();
    activeEngine.advance(deltaMs);
    const before = get().simTime;
    const snapshot = activeEngine.getSnapshot();
    if (snapshot.simTime === before && snapshot.running === get().running) return;
    syncFromEngine();
  },

  toggleRunning: () => {
    getEngine().toggle();
    set({ running: getEngine().isRunning() });
  },

  setSpeed: (speed) => {
    getEngine().setSpeed(speed);
    set({ speed });
  },

  launchScenario: (scenarioId) => {
    getEngine().reset(scenarioId);
    useUiStore.getState().selectExecution(undefined);
    useUiStore.getState().resetFilters();
    syncFromEngine(true);
  },

  resetSimulation: () => {
    const activeEngine = getEngine();
    activeEngine.reset(activeEngine.getScenarioId());
    syncFromEngine(true);
  },

  submitApproval: (requestId, decision, comment) => {
    getEngine().submitApproval(requestId, decision, comment);
    syncFromEngine(true);
  },

  reloadWorkflow: () => {
    const workflow = useWorkflowStore.getState().workflow;
    const scenarioId = get().scenarioId;
    engine = new SimulationEngine(workflow, scenarioId);
    syncFromEngine(true);
  },
}));
