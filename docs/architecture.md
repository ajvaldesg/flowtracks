# Architecture

## Goals

1. Visualise workflow executions as a physical world without coupling the simulation to the
   renderer.
2. Keep domain logic deterministic and framework-free so it can be tested, replayed and later
   fed by real providers.
3. Make the railroad world the first renderer, not the product itself.

## Layers

| Layer      | Location         | Depends on             | Must not                              |
| ---------- | ---------------- | ---------------------- | ------------------------------------- |
| Domain     | `src/domain`     | nothing                | import React, stores, providers       |
| Engine     | `src/engine`     | domain                 | touch DOM or Zustand                  |
| Stores     | `src/stores`     | engine, domain         | contain render/geometry logic         |
| Renderer   | `src/renderers`  | domain types, config   | read stores or provider payloads      |
| Components | `src/components` | stores, renderer props | mutate engine state                   |
| Providers  | `src/providers`  | domain event types     | leak provider fields into core events |

## Data flow

```
scenario + workflow data
        │
        ▼
SimulationEngine ── emit(WorkflowEvent) ──▶ event bus / event array
        │                                      │
        │ getSnapshot()                        │ replayEvents()
        ▼                                      ▼
simulationStore.tick()  ──▶ executionStore / eventStore / uiStore
        │
        ▼
React components ── props ──▶ RailroadMap (SVG)
```

The UI calls `tick(realDeltaMs)` every animation frame. The engine multiplies by the selected
speed and advances a **simulation clock**. Pausing simply stops the clock; no timers are cleared.
Executions, approvals and events are synced only when an event is emitted, so panels do not
re-render on every frame while trains move.

## Conditional routing

`WorkflowRoute.when` is an optional `Record<string, string>` guard compared against
`execution.metadata` (string equality). `selectSuccessRoute(workflow, nodeId, metadata)` applies
deterministic precedence: guarded routes whose guard matches (declaration order) first, then the
first unguarded `success`/`start` route. Recovery conditions never take guards, so retry/failure
behaviour is unchanged.

The default workflow uses this for a real docs-only bypass (`tests → review`, skipping
`security`), and the `docs-only` scenario spawns one flagged and one normal release to
demonstrate both paths. The renderer draws a switch marker wherever a node has more than one
forward route, so alternative geometry always corresponds to a real edge.

## Determinism

- `createRng(seed)` is mulberry32; every random choice (durations, failures) uses this RNG.
- Due work is ordered by `(time, kind, executionId)`; ties are stable.
- Event ids and run numbers come from monotonically increasing counters that reset with a
  scenario.
- Two engines with the same scenario and identical advance steps produce identical event logs
  (covered by a test).

Determinism makes demos reproducible and enables replay verification.

## Scheduling model

Each execution has one of:

- a **stage deadline** (`stage.endsAt`) while work runs;
- a **transition** (`startAt` → `endAt`) while the train travels;
- a **human gate** with no deadline (waiting until a decision).

`findNextDue(limit)` selects the earliest scheduled item, processes it, and repeats until the
clock reaches the target. Spawns and auto-approvals are queued in the same timeline, so pause,
speed and replay behave uniformly.

## Visual state derivation

- Train position = docking position, or interpolation of the route's cubic Bézier at
  `(simTime - transition.startAt) / duration`.
- Districts sit on a hand-placed organic plan with per-district rotations; routes are cubic
  Béziers with a deterministic lateral bow, trimmed to each rotated plot boundary.
- The railroad renderer projects world coordinates through a fixed 30° isometric transform
  (`src/renderers/railroad/isometric.ts`). Because the projection is affine, trains interpolate
  on the projected Bézier; rotations come from its tangent. Buildings are projected volumes
  (`isoBox`: footprint at two heights, two visible facades) and every label is screen-space text.
- Building faces are flat-shaded by pre-mixing colours in TS (`color.ts`) instead of relying on
  3D lighting or `color-mix()` support.
- The product tower floor count is derived, never stored:
  `floors = min(14, executions.filter(status === 'completed').length)`. The scene reserves the
  tower's vertical space so growth does not rescale the map, and the new floor fades in once
  (`ft-floor-rise`, disabled under reduced motion). Building kind is a static mapping from node
  id/type (`city.ts`), so no provider or domain field was added.
- Lit windows use a deterministic mask seeded by node id and floor index, driven by real stage
  activity; it never changes between frames without a state change.
- Stage/worker/status indicators come from `stageStates` and stage load counts.
- Bottleneck = busiest stage with at least two in-flight or waiting executions.
- No animation library holds train state; Framer Motion is used only for panel transitions.

## State stores

- `simulationStore` owns the engine singleton and mirrors clock/status/stats.
- `executionStore` holds execution and approval snapshots.
- `eventStore` holds the event log.
- `uiStore` holds selection, filters, environment, auto-scroll and panel visibility.
- `workflowStore` validates and stores workflow definitions.

Snapshots are cloned at the engine boundary so React never observes mutated engine objects.

## 3D renderer (City3D)

Reviewing the SVG map, Jonathan rejected the flat look ("no se ve nada real") and approved a
stylised low-poly 3D world. `src/renderers/city3d/` implements the same contract with three.js,
`@react-three/fiber` and `@react-three/drei` (React 19-compatible versions), while the SVG city
stays as the 2D view and fallback.

- The 3D module is loaded with `React.lazy`; `supportsWebGL()` gates the default and a
  `CanvasBoundary` swaps in the SVG map if a context fails. The 2D path never downloads three.js.
- Geometry is procedural and memoised: districts per kind in mid-high palettes with `Edges`
  outlines, instanced sleepers/fillers/skyline, PMREM `RoomEnvironment` IBL, a 3.5 key light with
  a 2048 shadow map, fill/rim lights, `ContactShadows`, ACES tone mapping and fog. The quality
  pass raised the map's mean luminance from ~15 to 54–55/255 with <1% near-black pixels and a
  5.3:1 building/background contrast.
- Routes become `CatmullRomCurve3` at rail height; trains are placed with `getPointAt`/`getTangent`
  from the simulation clock, so pause/speed/replay behave exactly like the 2D renderer.
- Labels (`RUN-####`, product plate) are DOM nodes positioned by projecting 3D anchors in a
  `useFrame` loop. This avoids React portals (drei `Html` raced React unmounts with React 19),
  keeps text upright and costs one style write per visible label per frame.
- The `3D / 2D` toggle keeps the canvas mounted and switches `frameloop` to `never`, so toggling
  never tears down a WebGL root mid-render.
- Accessibility is mirrored: the canvas carries an `aria-label` and a visually hidden list of real
  buttons selects districts and trains; orbit controls are pointer-only, so keyboard users get the
  same selection path without needing to navigate 3D space.

Performance note: static geometry is memoised; only train groups and the label layer update per
frame. Headless Edge uses SwiftShader (CPU rasteriser), which measures ~21 fps at 1600×1000 and
~60 fps at 430×932; a hardware GPU is required to hit the 55 fps target at desktop size.

## Alternatives considered

| Decision                   | Alternative                      | Why rejected                                                                                                                                                  |
| -------------------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SVG + isometric projection | Canvas / WebGL / Three.js        | Accessibility, keyboard focus and DOM testing survive; a fixed 30° projection gives the 2.5D read at ~460 SVG nodes and 60 fps, without a renderer dependency |
| Event-driven engine        | `setTimeout` animation per train | Timers drift, cannot pause/resume deterministically or replay                                                                                                 |
| Zustand                    | Redux / Context only             | Minimal boilerplate, selector-friendly, no provider nesting for high-frequency ticks                                                                          |
| Data-driven workflow       | Hard-coded stage array           | Blocks reuse for other pipelines and future providers                                                                                                         |
| Seeded RNG                 | `Math.random()`                  | Non-reproducible demos and flaky tests                                                                                                                        |
| Event log + replay         | Snapshot-only history            | Replay verifies state transitions and supports future audit features                                                                                          |
| Simulated providers now    | Live GitHub/Azure in MVP         | Requires backend auth and credentials; out of MVP scope and a security risk                                                                                   |

## Performance notes

- Snapshot cloning is O(executions + stages) per animation frame for the clock; execution/event
  snapshots are cloned only when an event is emitted.
- The map re-renders on clock ticks; the isometric scene is built once per workflow (and when the
  tower floor count changes) and memoised — 9 districts, 15 routes, ~1.1k SVG nodes. Sleepers are
  one multi-segment path per route; `Track`, `Station`, `Building`, the backdrop, the skyline and
  the static city context are memoised, so per tick only train groups reconcile. Measured 57–60
  fps with the concurrent scenario in headless Edge.
- Event feed renders the last 60 filtered events.
- Selectors return primitives or stable arrays; derived arrays are memoised in components.

## Accessibility decisions

- Stations and trains are `<g role="button" tabIndex={0}>` with descriptive `aria-label`s,
  keyboard activation and `<title>` tooltips.
- Status uses glyph + text + colour.
- Panels are labelled dialogs; Escape closes details/history.
- Animated pulses/dashes are disabled under `prefers-reduced-motion`; Framer transitions collapse
  to zero duration via the `useReducedMotion` hook.
- The map is horizontally scrollable with a visible "scroll or drag to pan" hint on wide screens.
- Isometric projection never touches text: labels, glyphs and ids are upright screen-space text
  with `aria-label`s on the interactive groups, and no information is conveyed by shading alone.

## Known architectural debt

- Workflow switching at runtime is not wired to a UI; `simulationStore.reloadWorkflow()` exists.
- Approval requests are engine-owned but not persisted; a backend contract is needed for real
  approvals.
- Replay reconstructs state but has no scrubbing UI.
