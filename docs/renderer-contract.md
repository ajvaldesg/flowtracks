# Renderer contract

The simulation engine and event model are renderer-agnostic. A renderer is a presentation layer
over the same domain state.

```ts
interface WorkflowRendererProps {
  workflow: WorkflowDefinition;
  executions: WorkflowExecution[];
  events: WorkflowEvent[];
  selectedExecutionId?: string;
  onExecutionSelect: (executionId: string) => void;
  onNodeSelect: (nodeId: string) => void;
  simTime: number; // simulation clock in ms
  reducedMotion?: boolean; // disables decorative motion
}
```

## Responsibilities

A renderer **must**:

- render only from the props above (no store reads, no provider calls);
- keep interactive targets keyboard reachable with accessible names;
- communicate status with text/icon in addition to colour;
- derive motion from `simTime` and execution transitions so pause and speed work automatically;
- degrade gracefully when `reducedMotion` is true;
- render any validated workflow, including unknown node ids (fallback layout).

A renderer **must not**:

- mutate executions/events;
- own timers or animation state that diverges from the simulation clock;
- call provider APIs or persist data;
- encode stage names or provider specifics.

## Railroad implementation

`src/renderers/railroad` contains:

- `railroadLayout.ts` — deterministic station positions and cubic Bézier route geometry, plus
  Bézier sampling for position/angle.
- `RailroadMap.tsx` — SVG composition, train docking, stage load, bottleneck ring.
- `Station.tsx` — abstract terminal building, status ring, workers, count badges.
- `Track.tsx` — base/return track styling, direction arrow, active highlight.
- `Train.tsx` — locomotive + cars, selecting, label, upright text.
- `WorkerActivity.tsx` — cyan worker pulse primitive.

Geometry rules:

- Stations are laid out on two switchback rows; recovers route as U-shaped tracks below their
  row and diagonals bow toward the map centre.
- Every route's endpoint is offset to the station boundary; a layout test asserts recovery
  tracks never cross unrelated station boxes.
- Trains dock in a 2-column yard beneath their station; clusters show a `×N` badge and only the
  first two docked trains show labels (selected trains always do) to avoid collisions.
- Travelling labels appear only mid-route, keeping station cards clear.

## Adding another world

1. Create `src/renderers/<world>/` and implement the props contract.
2. Map workflow nodes to positions/geometry for that world.
3. Reuse `simTime` + transitions for movement; do not add a second clock.
4. Add a renderer switcher (not part of the MVP) and keep the engine untouched.
5. Run the same UI tests against accessible names and reduced motion.

Candidate worlds: factory floor, airport board, cloud city, technical topology. The contract is
intentionally small so these can be added without rewriting the engine.
