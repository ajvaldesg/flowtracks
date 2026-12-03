# FlowTracks

**A live visual map for software delivery, AI agents and technical workflows.**

FlowTracks turns software workflows into a living operations map. Workflow stages are
railroad stations, executions are trains, work items are train cars, automated agents are cyan
workers and human approvals are stations where a train waits for a decision. Every visual change
is derived from an emitted domain event — nothing on the map is decorative-only.

The MVP is a frontend-first, deterministic simulation with synthetic data. It is deliberately
built as a **workflow visualisation engine**, not a hard-coded railroad animation: workflows are
data, providers are adapters and renderers implement a shared contract.

![FlowTracks dashboard](docs/screenshots/dashboard-desktop.png)

## Product overview

- **FlowTracks City 3D**: a low-poly 3D city rendered with three.js + react-three-fiber — real
  perspective, an orbitable camera, soft shadows, procedural buildings for every workflow stage,
  detailed freight trains on Catmull-Rom rails and a product tower that gains one floor per
  completed release (max 14). Everything is procedural geometry: no external models or textures.
- A full **2D SVG city** remains available through the `3D / 2D` toggle and is used automatically
  as a fallback when WebGL is unavailable. Both renderers share the same contract, zoom,
  selection and reduced-motion rules.
- Data-driven workflow definition (nodes, routes, durations, retry limits, human gates) with
  **conditional routes**: `when` guards on execution metadata drive real bypasses (docs-only
  changes skip Security).
- Product tower that grows with completed releases (`floors = min(14, completed)`), plus a
  `Product tower · N floors` HUD chip.
- Multiple concurrent executions with seeded, deterministic behaviour.
- Running, waiting, retrying, failed and completed states with labels and glyphs (never colour alone).
- Human approval panel (approve, reject, request changes, optional comment).
- Failure/retry simulation with visible return tracks.
- Execution details drawer with stage progress, retries, commit metadata and event timeline.
- Live event feed with filters by execution, stage, status and event type.
- Summary metrics, bottleneck highlighting, pause/resume, speed (0.5×–4×), replay and reset.
- Responsive desktop-first layout; mobile gets a map/activity tab split and horizontal pan.
- Respects `prefers-reduced-motion`.

### 3D city (default renderer)

WebGL low-poly city with an orbitable camera, procedural districts, detailed freight trains and
the product tower. Train ids appear on hover or when selected (never as persistent clutter); the
`3D / 2D` toggle switches to the SVG city. `?debug=1` hides the HUD for clean captures.

![FlowTracks 3D city](docs/screenshots/city3d-desktop-0.png)

![3D city at five releases](docs/screenshots/city3d-desktop-5.png)

![Freight train close-up](docs/screenshots/city3d-train-detail.png)

The train can be reviewed in isolation with `?debug=train` (neutral studio, IBL, auto-fitted
three-quarter camera) and `?debug=train&view=side` (orthographic side elevation):

![Train studio](docs/screenshots/train-studio.png)

![Train studio side elevation](docs/screenshots/train-studio-side.png)

### Product tower (2D SVG view)

The tower is the tallest structure in the city: 20 u per floor, a setback and cornice on every
floor, lit windows per storey and one anchored plate (`SITE CLEARED` at zero releases,
`PRODUCT · N RELEASES` otherwise). Five releases read as five bands; the crane only appears while
a release is in `deploy`/`production`.

![Product tower at five releases](docs/screenshots/city-product-tower.png)

![Product tower detail at 2x](docs/screenshots/city-tower-detail.png)

## Live demo

**https://ajvaldesg.github.io/flowtracks/** — deployed from `main` with GitHub Pages (MIT licensed).

The city map defaults to the WebGL 3D renderer; it needs WebGL. Without it (or with `2D` selected)
the app falls back to the SVG city automatically.

## Local development

Requirements: Node.js 20+ (tested on Node 24) and npm. The default map is the WebGL 3D renderer
(three.js · @react-three/fiber · @react-three/drei, loaded lazily); the SVG city stays available
from the `3D / 2D` toggle.

```bash
npm install
npm run dev
```

Open the printed URL (default <http://localhost:5173/>).

### Available npm commands

| Command                           | Purpose                                           |
| --------------------------------- | ------------------------------------------------- |
| `npm run dev`                     | Start Vite with HMR                               |
| `npm run build`                   | Type-check (`tsc -b`) and build production assets |
| `npm run preview`                 | Preview the production build                      |
| `npm test`                        | Run Vitest suite once                             |
| `npm run test:watch`              | Watch mode                                        |
| `npm run lint`                    | ESLint flat config over the repo                  |
| `npm run typecheck`               | TypeScript project build check                    |
| `npm run format` / `format:check` | Prettier write / verify                           |

## Architecture

```
UI components (React)           stores (Zustand)
┌──────────────────────┐        ┌─────────────────────────────┐
│ Header / metrics     │◀──────▶│ simulationStore (driver)     │
│ EventFeed / drawers  │        │ executionStore · eventStore  │
│ ApprovalPanel        │        │ uiStore · workflowStore      │
└──────────┬───────────┘        └──────────────┬──────────────┘
           │ props                            │ snapshot / actions
           ▼                                  ▼
┌──────────────────────┐        ┌─────────────────────────────┐
│ Renderer contract    │◀───────│ SimulationEngine            │
│ RailroadMap (SVG)    │        │ deterministic clock + RNG   │
└──────────────────────┘        │ emits WorkflowEvent         │
                                └──────────────┬──────────────┘
                                               │ ProviderAdapter (future)
                                               ▼
                                GitHub Actions · Azure DevOps · OTel
```

Key rules:

- `src/domain` has no React, no DOM and no provider-specific fields.
- `src/engine` owns simulation time, random seeds, scheduling and event emission.
- `src/renderers` only receives `WorkflowRendererProps` and derives every visual from it.
- `src/stores` adapt engine snapshots to UI state; components never mutate the engine.
- Provider-specific data belongs in `event.metadata`, never in the core event model.

See [docs/architecture.md](docs/architecture.md) for decisions and alternatives.

## Domain model

`WorkflowDefinition` → `WorkflowNode[]` + `WorkflowRoute[]`. Executions track per-stage status,
attempts, timings, retries, transitions and metadata. `WorkflowEvent` is the single source of
truth for activity; `replayEngine` rebuilds execution state from the event log.

Documents:

- [Event model](docs/event-model.md)
- [Workflow schema](docs/workflow-schema.md)
- [Renderer contract](docs/renderer-contract.md)
- [Roadmap](docs/roadmap.md)

## Event flow

1. A scenario seeds a spawn queue in the engine (deterministic seed).
2. The engine creates an execution, starts the Depot stage and emits
   `execution.created` → `execution.started` → `stage.started`.
3. Stage completion emits `stage.completed` (or `deployment.completed`), then a `stage.queued`
   event for the destination while the train travels along a route.
4. Failures emit `stage.failed` → `stage.retrying` and route through a recovery track.
5. Human gates emit `approval.requested` and park the execution; decisions emit
   `approval.approved` / `approval.rejected` / `changes.requested`.
6. Terminal arrival emits `execution.completed`; exhausted retries emit `execution.failed`.
7. Stores receive immutable snapshots after each tick; the renderer interpolates train position
   from `simTime` and the current transition — never from wall-clock animation state.

## Simulation scenarios

Launch any scenario from the header selector:

| Scenario                       | Demonstrates                       |
| ------------------------------ | ---------------------------------- |
| Happy path                     | Full pipeline to Production        |
| Build failure + retry          | Retry track and second attempt     |
| Security rejection             | Recovery route back to Build       |
| Changes requested              | Code review loop back to Build     |
| Waiting for human approval     | Manual decision required           |
| Deployment failure + retry     | Deploy retry loop                  |
| Multiple concurrent executions | Five staggered trains              |
| Bottleneck at Automated Tests  | Slower stages and queue contention |
| Docs-only bypass               | Conditional route skips Security for docs-only releases |

Scenarios are pure data in `src/engine/scenarios.ts`; add one by appending an object.

## Defining a workflow

```jsonc
{
  "id": "software-delivery",
  "name": "Software Delivery",
  "version": "1.0",
  "startNodeId": "depot",
  "nodes": [
    { "id": "depot", "label": "Depot", "type": "queue", "durationRange": [1200, 2400] },
    {
      "id": "build",
      "label": "Build",
      "type": "automated",
      "durationRange": [3200, 5200],
      "maxRetries": 3,
    },
    { "id": "approval", "label": "Human Approval", "type": "human" },
    { "id": "production", "label": "Production", "type": "terminal" },
  ],
  "routes": [
    { "id": "depot-build", "from": "depot", "to": "build", "condition": "start" },
    { "id": "build-retry", "from": "build", "to": "build", "condition": "retry" },
    {
      "id": "approval-production",
      "from": "approval",
      "to": "production",
      "condition": "approved",
    },
  ],
}
```

Validate with `validateWorkflow()` before use. The renderer falls back to a generic serpentine
layout when node ids are not part of the demo layout, so custom workflows still render.

## Adding a provider

1. Implement `ProviderAdapter` from `src/providers/types.ts`.
2. Normalise external payloads into `WorkflowEvent` (provider fields go in `metadata`).
3. Run the normalised events through the same stores/renderer; no visual component changes.
4. Keep credentials in a backend proxy — never in the browser.

Placeholders and mapping tables live in `src/providers/github/README.md` and
`src/providers/azureDevOps/README.md`.

## Adding a visual renderer

Implement `WorkflowRendererProps` and render from workflow + executions + simTime. The renderer
must not know about providers, stores or simulation internals. A renderer can be swapped by
replacing the component passed to `App`; the simulation engine is unchanged. Candidate worlds:
factory, airport, cloud city, technical topology.

## Testing

```bash
npm test
```

Coverage includes: workflow validation, engine determinism, pause/resume, speed scaling, retry
routing, human approval and rejection, concurrent executions, replay consistency, event
filtering, selection, layout geometry (no tracks crossing stations), isometric projection maths
(known coordinates, ground-plane invertibility, Bézier affine invariance, viewport fitting),
city mapping (building kind per node, fallback by type), conditional routing (`when` precedence,
docs-only bypass skips Security, normal releases still scan), product tower floors (0/1/5/cap
and active-site detection), projected footprints/labels/routes (no overlaps, nothing outside the
frame, fully built tower, background blocks clear of rails), reduced-motion rendering and
accessibility names for buildings and trains.

## Current limitations

- Data is simulated; no GitHub Actions, Azure DevOps, Application Insights, OpenTelemetry or AI
  agent telemetry is connected.
- One workflow definition is used at runtime (the store validates additional definitions, but the
  engine is instantiated for the default workflow).
- No persistence: refresh restarts the simulation. History is in-memory.
- Replay is deterministic scenario restart plus event-log reconstruction; there is no scrubbing
  UI for historical timelines yet.
- The 3D renderer needs WebGL; without it the app falls back to the SVG city and says so.
- On screens ≤640 px the map starts in the 2D renderer to keep the first load light; the `3D`
  toggle lazily mounts the WebGL city there.
- The 3D scene targets 55+ fps on a hardware GPU. Headless Edge (SwiftShader, software) renders
  ~22 fps at 1600×1000 and ~60 fps at mobile size; this is a software-rasterizer limit, not a
  scene-budget result.
- The 2D map fits narrow screens at 100% and hides building signs below 640 px (a hint plus the
  station inspector identify a tapped district); there is no pinch-zoom, only the zoom buttons.
- The isometric view is a fixed 30° projection: the city cannot be freely rotated or orbited, and
  occlusion is handled by painter ordering rather than a depth buffer.
- Conditional routes are evaluated on execution metadata only (no expressions); all `when` values
  are string equality checks.
- Building detail is hand-authored per architecture kind; arbitrary workflow node ids reuse the
  closest archetype by node type instead of generating new architecture.
- Approvals are local UI actions with no authentication or audit backend.

## Security and privacy

- No secrets, tokens or production credentials.
- No real company names, repositories or personal data; authors, commits and branches are
  synthetic.
- No persistence of sensitive information.
- Imported workflow definitions are validated before use.
- Future provider integrations must authenticate in a backend; tokens never ship to the client.

**All demo data is synthetic.**

## Roadmap

- Provider adapters with a backend proxy (GitHub Actions, Azure DevOps).
- OpenTelemetry / AI agent telemetry ingestion and a provider registry.
- Multi-workflow switching and a workflow import UI.
- Persisted runs, search and event-log scrubbing replay.
- Additional renderers (factory, airport, cloud city, topology).
- Approval audit trail and role-based review.

## Acceptance criteria

| Criterion                                    | Status                                           |
| -------------------------------------------- | ------------------------------------------------ |
| Starts with documented commands              | ✅ `npm install && npm run dev`                  |
| Map renders from workflow configuration      | ✅ data-driven, generic fallback layout          |
| ≥5 simultaneous executions                   | ✅ `Multiple concurrent executions` scenario     |
| Trains move according to emitted events      | ✅ position derived from transition + simTime    |
| At least one execution fails and retries     | ✅ build/security/deploy scenarios               |
| At least one waits for human approval        | ✅ waiting scenario + approval panel             |
| Approval/rejection changes the path          | ✅ approved → Deploy; rejected → Code Review     |
| Event feed updates in real time              | ✅ filtered live log                             |
| Clicking a train opens accurate details      | ✅ drawer + keyboard activation                  |
| Pause, resume, speed, reset, replay work     | ✅ header controls + engine tests                |
| Reduced motion supported                     | ✅ CSS media + renderer prop, tested             |
| Core domain tests pass                       | ✅ 84 tests (75 v2 + 9 3D model)                        |
| No secrets or private data                   | ✅ synthetic fixtures only                       |
| README explains future provider integrations | ✅ provider contract + docs                      |
| Original visual design                       | ✅ original SVG city, tracks, trains and layout  |
| 2.5D isometric perspective                   | ✅ projected SVG blocks, rails, sleepers, trains |
| Isometric city with distinct buildings       | ✅ 9 architectures + skyline, streets and cargo  |
| Product tower grows with completed releases  | ✅ floors = min(14, completed), HUD + plate      |

## Repository layout

```
src/
  app/            App shell and page composition
  components/     Header, metrics, feed, details, approvals, layout
  domain/         Workflow, execution, events, approvals (no React)
  engine/         Simulation engine, event bus, replay, scenarios, RNG
  renderers/      Renderer contract + railroad SVG renderer
  providers/      Adapter contract and mock/GitHub/Azure placeholders
  stores/         Zustand stores (simulation, executions, events, UI, workflow)
  config/         Default workflow and theme tokens
  hooks/          Driver, reduced motion, wall clock
  utils/          Metrics, formatting, bottleneck detection
  tests/          Vitest + React Testing Library suites
docs/             Architecture, event model, schema, renderer contract, roadmap
```
