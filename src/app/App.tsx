import { useEffect, useMemo, useState } from 'react';
import { lazy, Suspense } from 'react';
import { ApprovalPanel } from '../components/approvals/ApprovalPanel';
import { CanvasBoundary } from '../components/layout/CanvasBoundary';
import { HistoryPanel } from '../components/dashboard/HistoryPanel';
import { MapLegend } from '../components/dashboard/MapLegend';
import { MapZoomControls } from '../components/dashboard/MapZoomControls';
import { MetricsBar } from '../components/dashboard/MetricsBar';
import { StationInspector } from '../components/dashboard/StationInspector';
import { ExecutionDetailsDrawer } from '../components/details/ExecutionDetailsDrawer';
import { EventFeed } from '../components/events/EventFeed';
import { Header } from '../components/layout/Header';
import { getScenario } from '../engine/scenarios';
import { useReducedMotion, useSimulationDriver } from '../hooks';
import { productFloors } from '../renderers/railroad/city';
import { RailroadMap } from '../renderers/railroad/RailroadMap';
import { supportsWebGL } from '../renderers/city3d/webgl';
import { useExecutionStore } from '../stores/executionStore';
import { useSimulationStore } from '../stores/simulationStore';
import { useUiStore } from '../stores/uiStore';
import { useWorkflowStore } from '../stores/workflowStore';
import { findBottleneck } from '../utils/metrics';

type MobileTab = 'map' | 'activity';

const City3D = lazy(() => import('../renderers/city3d/City3D'));
const TrainStudio = lazy(() => import('../renderers/city3d/TrainStudio'));

export default function App() {
  useSimulationDriver();
  const init = useSimulationStore((state) => state.init);
  const simTime = useSimulationStore((state) => state.simTime);
  const scenarioId = useSimulationStore((state) => state.scenarioId);
  const executions = useExecutionStore((state) => state.executions);
  const workflow = useWorkflowStore((state) => state.workflow);
  const selectedExecutionId = useUiStore((state) => state.selectedExecutionId);
  const selectExecution = useUiStore((state) => state.selectExecution);
  const selectStage = useUiStore((state) => state.selectStage);
  const mapZoom = useUiStore((state) => state.mapZoom);
  const setMapZoom = useUiStore((state) => state.setMapZoom);
  const reducedMotion = useReducedMotion();
  const [mobileTab, setMobileTab] = useState<MobileTab>('map');
  const [webglAvailable] = useState(() => supportsWebGL());
  const [isNarrow] = useState(
    () => typeof window !== 'undefined' && window.innerWidth <= 640,
  );
  const debugView = useMemo(
    () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('debug'),
    [],
  );
  const debugTrain = useMemo(
    () =>
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('debug') === 'train',
    [],
  );
  const shadowsEnabled = useMemo(
    () =>
      typeof window === 'undefined' ||
      new URLSearchParams(window.location.search).get('shadows') !== '0',
    [],
  );
  const [viewMode, setViewMode] = useState<'3d' | '2d'>(() => (isNarrow ? '2d' : '3d'));
  // Keep the WebGL canvas mounted once used (toggling is safe), but never pay the
  // three.js chunk on a mobile 2D-first load.
  const [hasMounted3d, setHasMounted3d] = useState(!isNarrow);

  useEffect(() => {
    init();
  }, [init]);

  // Debug captures can request an initial dolly without exposing HUD controls.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (!params.has('debug')) return;
    const zoom = Number(params.get('zoom'));
    if (Number.isFinite(zoom)) setMapZoom(Math.min(2, Math.max(1, zoom)));
  }, [setMapZoom]);

  const scenario = useMemo(() => getScenario(scenarioId), [scenarioId]);
  const bottleneckId = useMemo(() => findBottleneck(workflow, executions), [workflow, executions]);
  const towerFloors = useMemo(() => productFloors(executions), [executions]);
  const bottleneckLabel = workflow.nodes.find((node) => node.id === bottleneckId)?.label;

  const mapProps = {
    workflow,
    executions,
    events: [],
    selectedExecutionId,
    onExecutionSelect: selectExecution,
    onNodeSelect: selectStage,
    simTime,
    viewScale: mapZoom,
    reducedMotion,
  };

  if (debugTrain) {
    return (
      <Suspense fallback={<div className="h-screen w-screen bg-[#0b1220]" />}>
        <TrainStudio />
      </Suspense>
    );
  }

  return (
    <div className="min-h-screen bg-[#04080f] text-slate-200">
      <Header />

      <main className="mx-auto flex max-w-[1800px] flex-col gap-3 px-3 pb-8 pt-3 sm:px-4">
        <MetricsBar />

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800/60 bg-[#070f1c]/60 px-3 py-1.5">
          <p className="min-w-0 text-[10.5px] text-slate-400">
            <span className="font-semibold uppercase tracking-[0.1em] text-slate-300">
              {scenario.name}
            </span>
            <span className="mx-1.5 hidden text-slate-700 sm:inline">|</span>
            <span className="hidden sm:inline">{scenario.description}</span>
          </p>
          <div className="flex items-center gap-3 text-[10px]">
            {bottleneckLabel ? (
              <span className="rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-amber-200">
                ⚠ Bottleneck · {bottleneckLabel}
              </span>
            ) : (
              <span className="text-slate-600">No bottleneck detected</span>
            )}
            <span className="hidden text-slate-600 sm:inline">
              sim clock {Math.floor(simTime / 1000)}s
            </span>
          </div>
        </div>

        <nav className="flex gap-1 lg:hidden" aria-label="Dashboard views">
          {(['map', 'activity'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setMobileTab(tab)}
              aria-pressed={mobileTab === tab}
              className={`flex-1 rounded-md border px-3 py-1.5 text-[11px] font-medium capitalize transition ${
                mobileTab === tab
                  ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-200'
                  : 'border-slate-800 bg-[#070f1c] text-slate-400'
              }`}
            >
              {tab === 'map' ? 'Workflow map' : 'Activity & approvals'}
            </button>
          ))}
        </nav>

        <div className="flex flex-col gap-3 lg:grid lg:grid-cols-[minmax(0,1fr)_370px] lg:items-stretch">
          <section
            aria-label="Railroad workflow map"
            className={`relative overflow-hidden rounded-2xl border border-slate-800/80 bg-[#050b16] lg:h-[calc(100vh-286px)] lg:min-h-[480px] ${
              mobileTab === 'map' ? 'h-[360px]' : 'hidden lg:block'
            }`}
          >
            {webglAvailable && hasMounted3d && (
              <div className={viewMode === '3d' ? 'h-full w-full' : 'hidden'}>
                <CanvasBoundary fallback={<RailroadMap {...mapProps} />} onError={() => setViewMode('2d')}>
                  <Suspense
                    fallback={
                      <div className="flex h-full items-center justify-center text-[11px] uppercase tracking-[0.18em] text-slate-500">
                        Loading 3D city…
                      </div>
                    }
                  >
                    <City3D {...mapProps} isActive={viewMode === '3d'} debug={debugView} shadows={shadowsEnabled} hidePlate={isNarrow} />
                  </Suspense>
                </CanvasBoundary>
              </div>
            )}
            {(!webglAvailable || viewMode === '2d') && <RailroadMap {...mapProps} />}
            {!debugView && (
            <div className="absolute left-3 top-3 z-10 flex rounded-lg border border-slate-700/80 bg-[#071020]/95 p-0.5 text-[10px] font-semibold shadow-lg backdrop-blur">
              {(['3d', '2d'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={viewMode === mode}
                  onClick={() => {
                    if (mode === '3d' && webglAvailable) setHasMounted3d(true);
                    setViewMode(webglAvailable ? mode : '2d');
                  }}
                  disabled={mode === '3d' && !webglAvailable}
                  className={`rounded px-2.5 py-1 uppercase tracking-[0.1em] transition ${
                    viewMode === mode
                      ? 'bg-cyan-500/15 text-cyan-200'
                      : 'text-slate-400 hover:text-slate-200'
                  } ${mode === '3d' && !webglAvailable ? 'cursor-not-allowed opacity-40' : ''}`}
                >
                  {mode}
                </button>
              ))}
            </div>
            )}
            {!webglAvailable && !debugView && (
              <div className="absolute left-3 top-12 z-10 max-w-[240px] rounded border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-[9.5px] text-amber-200">
                WebGL no disponible: vista 2D
              </div>
            )}
            {!debugView && (
              <>
                <div className="pointer-events-none absolute bottom-11 left-2 z-10 max-w-[52%] rounded border border-slate-700/80 bg-[#050b16]/95 px-2 py-1 text-[9.5px] font-medium leading-tight text-slate-200 shadow-sm backdrop-blur sm:hidden">
                  Tap a district
                </div>
                <StationInspector />
                <MapZoomControls />
                <MapLegend productFloors={towerFloors} />
              </>
            )}
          </section>

          <aside
            className={`flex min-h-0 flex-col gap-3 lg:h-[calc(100vh-286px)] ${
              mobileTab === 'activity' ? 'min-h-[560px]' : 'hidden lg:flex'
            }`}
            aria-label="Activity and approvals"
          >
            <ApprovalPanel />
            <EventFeed />
          </aside>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-slate-500">
          <span>
            FlowTracks MVP · frontend-first simulation · all executions, commits and authors are
            synthetic demo data.
          </span>
          <span>
            Provider integrations (GitHub Actions, Azure DevOps, OpenTelemetry) are adapter-ready,
            not connected.
          </span>
        </footer>
      </main>

      <ExecutionDetailsDrawer />
      <HistoryPanel />
    </div>
  );
}
