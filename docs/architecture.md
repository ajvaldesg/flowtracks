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
- Rotations come from the Bézier tangent; labels counter-rotate to stay upright.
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

## Alternatives considered

| Decision                | Alternative                      | Why rejected                                                                             |
| ----------------------- | -------------------------------- | ---------------------------------------------------------------------------------------- |
| SVG renderer            | Canvas / WebGL / Three.js        | Accessibility and interactivity matter more than 3D; SVG is sufficient and deterministic |
| Event-driven engine     | `setTimeout` animation per train | Timers drift, cannot pause/resume deterministically or replay                            |
| Zustand                 | Redux / Context only             | Minimal boilerplate, selector-friendly, no provider nesting for high-frequency ticks     |
| Data-driven workflow    | Hard-coded stage array           | Blocks reuse for other pipelines and future providers                                    |
| Seeded RNG              | `Math.random()`                  | Non-reproducible demos and flaky tests                                                   |
| Event log + replay      | Snapshot-only history            | Replay verifies state transitions and supports future audit features                     |
| Simulated providers now | Live GitHub/Azure in MVP         | Requires backend auth and credentials; out of MVP scope and a security risk              |

## Performance notes

- Snapshot cloning is O(executions + stages) per animation frame for the clock; execution/event
  snapshots are cloned only when an event is emitted.
- The map re-renders on clock ticks; SVG node counts are small (9 stations, 15 routes).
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

## Known architectural debt

- Workflow switching at runtime is not wired to a UI; `simulationStore.reloadWorkflow()` exists.
- Approval requests are engine-owned but not persisted; a backend contract is needed for real
  approvals.
- Replay reconstructs state but has no scrubbing UI.
