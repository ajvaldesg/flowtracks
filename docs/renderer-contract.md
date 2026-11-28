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
  viewScale?: number; // presentation zoom (1 = fit)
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

## City renderer (isometric, 2.5D)

The railroad world is drawn in a 30° isometric projection; the domain, engine and layout stay
flat. `railroadLayout.ts` keeps **world** coordinates (`x`, `y` on the ground plane); only the
renderer projects to screen space.

```
screenX = (x - y) * cos30
screenY = (x + y) * sin30 - z
```

Consequences and invariants:

- The projection is affine, so a cubic Bézier in world space projects to the Bézier of the
  projected control points. Trains interpolate in screen space without resampling error — a test
  asserts `project(bezier(t)) === bezier(project(t))`.
- `z` is height above the ground plane; station blocks extrude by `ISO_BLOCK_HEIGHT` (~21 px at
  fit scale) and trains are lifted a few pixels for volume.
- The projection is invertible on the ground plane (`unprojectGround`), which keeps pointer and
  test maths simple. The z axis is not recoverable from a single screen point.
- `buildIsoScene(layout)` fits all geometry into a 900×620 frame (padding 40, reserved space for
  floating labels and dock yards) and returns projected stations and routes. The fit is
  deterministic; `viewScale` only changes the rendered size, never the projection.
- Because projection is a bijection, non-overlapping world footprints stay non-overlapping on
  screen. Layout tests assert this directly on the projected rhombi, and assert that projected
  routes never pass through uninvolved station footprints (point-in-polygon).
- Text is **not** projected: station labels, glyphs and train ids are drawn upright in screen
  space so they stay readable at every angle.

### City districts (buildings)

Every workflow node is a district building with its own architecture, all built from projected
axis-aligned volumes (`isoBox`) with a lit top face, two shaded facades, ground shadow, sidewalk
plinth, a thin street strip, a lamp and two trees:

| Node            | Kind      | Architecture                                                          |
| --------------- | --------- | --------------------------------------------------------------------- |
| `depot`         | warehouse | low warehouse + parapet, stacked containers on the plot               |
| `specification` | studio    | low studio with a glass front and a setback upper volume              |
| `build`         | factory   | sawtooth skylights, two chimneys, loading door                        |
| `tests`         | lab       | glazed QA block with AC units and an annex                            |
| `security`      | vault     | reinforced base, perimeter wall, watchtower with a beacon             |
| `review`        | office    | podium + mid-rise tower with a six-row window grid                    |
| `approval`      | civic     | civic hall with portico columns, pediment, plaza and flagpole         |
| `deploy`        | logistics | hub with loading canopy, dock doors, roof vents and a yard crane      |
| `production`    | product   | construction site: foundation, tower floors, scaffolding, tower crane |

Window panels are parallelograms on the facade; the number of lit windows follows the stage's
real activity (`activeWorkers`, waiting executions, passed state) with a deterministic mask, so
lighting never flickers between frames. Inactive plots are dimmer; active plots glow through
their plinth and signage. Unknown node ids fall back by node type (queue → warehouse,
automated → factory, human → civic, terminal → office).

A floating label card sits above each building on a short leader line: name, type glyph, the
architecture name and a status dot. The product landmark shifts its card left so a fully built
tower never covers the depot behind it.

All of it is still inside the `<g role="button" tabIndex={0} aria-label=…>`, so keyboard
activation, focus rings, `aria-pressed` and the accessible name are unchanged.

### Product tower

`production` is the product under construction:

- `floors = min(14, completedExecutions)` (completed status only, no new domain state),
  computed in `city.ts` and asserted for 0 / 1 / 5 / cap.
- 0 releases = cleared site (dashed footprint, crane, "SITE CLEARED"); each completed release
  adds a floor with lit windows, a parapet outline and a brief fade-in (`.ft-floor-rise`,
  disabled under reduced motion). The newest floor is highlighted.
- The tower crane and scaffolding brighten while a release is genuinely in `deploy`/`production`;
  there is no perpetual animation.
- A `PRODUCT · N RELEASES` plate sits on the foundation, and the map HUD shows
  `Product tower · N floors` next to the legend.
- The scene reserves the tower's vertical space so growth never rescales the map.

### Elevated tracks and freight trains

- Tracks sample the projected Bézier and emit two parallel rails plus a single sleeper path
  (one `<path>` with many segments — cheap to reconcile). Return tracks are dashed coral at
  ~0.3 opacity and light up while a train is on them.
- The active-route highlight reuses the `ft-track-active` dash animation and is disabled under
  `prefers-reduced-motion` / `reducedMotion`.
- Trains are freight consists: a locomotive with cab, windshield, headlight, technical roof and
  pantograph, bogies and wheels, plus 2–4 flatcars carrying containers in a per-execution
  colour. An elliptical ground shadow and a small elevation offset sell the elevated viaduct.
- Orientation comes from the projected tangent; ids stay upright.
- Dock yards under every building are projected platforms; when no train is parked they show
  stacked cargo and small containers, and clusters show a `×N` badge.
- Depth order: routes, then buildings sorted by ground `y`, then trains sorted by `y`, so nearer
  objects paint last.

### City implementation files

- `railroadLayout.ts` — world layout: station positions, footprint constants, cubic Bézier route
  geometry, sampling for position/angle.
- `isometric.ts` — projection, viewport fitting, scene builder, rail/sleeper sampling and
  polygon predicates used by tests.
- `color.ts` — `mixHex` for shaded faces (SVG cannot rely on `color-mix()` everywhere).
- `city.ts` — building kinds, specs, floors, window masks, face panels, palettes.
- `Building.tsx` — per-kind architecture, product tower, construction site.
- `RailroadMap.tsx` — SVG composition, static skyline/backdrop, docking, stage load, bottleneck.
- `Station.tsx` — plot plinth, label card, workers, badges, dock yard and parked cargo.
- `Track.tsx` — ballast, rails, sleepers, arrow, active highlight.
- `Train.tsx` — freight locomotive + container cars, selection, upright label.
- `WorkerActivity.tsx` — cyan worker pulse primitive.

Geometry rules:

- Stations are laid out on two switchback rows; recovery routes use U-shaped tracks below their
  row and diagonals bow toward the map centre.
- Every route's endpoint is offset to the station footprint boundary; the flat layout test still
  asserts recovery tracks never cross unrelated station boxes in world space.
- Trains dock in a 2-column yard beneath their station; clusters show a `×N` badge and only the
  first two docked trains show labels (selected trains always do). Docked labels are staggered by
  column so neighbouring labels cannot collide.
- Travelling labels appear only mid-route, keeping station cards clear.

## Adding another world

1. Create `src/renderers/<world>/` and implement the props contract.
2. Map workflow nodes to positions/geometry for that world.
3. Reuse `simTime` + transitions for movement; do not add a second clock.
4. Add a renderer switcher (not part of the MVP) and keep the engine untouched.
5. Run the same UI tests against accessible names and reduced motion.

Candidate worlds: factory floor, airport board, cloud city, technical topology. The contract is
intentionally small so these can be added without rewriting the engine.
