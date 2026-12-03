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

### Organic plan and curved rails

Districts are hand-placed on an irregular S-plan (`railroadLayout.ts`), not on a grid: varied
spacing, varied depth and a per-district rotation (up to ~11°) so buildings face the rails.
Plot sizes are architecture-driven (factory 48×28, office 34×20, …), and route endpoints are
trimmed to the rotated plot boundary.

- Every forward route is a cubic Bézier with a deterministic lateral bow, so a train leaves one
  district and arrives at another along a curve.
- Recovery routes bow strongly toward the map centre (or make a U below their row) and stay
  dashed coral.
- Districts with more than one forward route get a visible **switch marker** at the route start,
  because the alternative path is a real conditional edge — not decoration.
- Background chrome: static skyline, street strips per plot, a central plaza with a monument,
  and non-interactive filler blocks. Tests assert fillers/monument never sit on a rail or a plot.

### City districts (buildings)

Every workflow node is a district building with its own architecture, all built from projected
volumes (`isoBox`, rotated in the ground plane) with a lit top face, shaded facades, ground
shadow, sidewalk plinth, a thin street strip, a lamp and two trees:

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

Each building has exactly **one** upright sign: a single-line card with a status dot, the type
glyph and the stage name, attached by a short leader. A deterministic placement pass tries
nearest offsets and guarantees that no sign overlaps another sign, a foreign footprint or a dock
yard, and that every sign stays inside the frame. The product landmark is the exception: its
only sign is the plate anchored to the foundation (`SITE CLEARED` at zero releases,
`PRODUCT · N RELEASES` otherwise) — no floating card, no duplicate text.

On narrow screens (≤640 px) the floating signs are hidden because the whole city is fitted at
100% and the text would be unreadable. A compact `Toca un distrito` hint sits above the legend
(bottom-left, clear of the zoom control) and tapping a district opens the station inspector; QA
asserts every interactive building box stays inside the map frame. The HUD chip shortens to
`Tower · N floors` at that width.

All of it is still inside the `<g role="button" tabIndex={0} aria-label=…>`, so keyboard
activation, focus rings, `aria-pressed` and the accessible name are unchanged.

### Product tower

`production` is the product under construction:

- `floors = min(14, completedExecutions)` (completed status only, no new domain state),
  computed in `city.ts` and asserted for 0 / 1 / 5 / cap.
- The tower is deliberately oversized: 16 u base, **20 u per floor**, ~26×20 u footprint. At five
  releases it is ~2.5× the average building height, and the scene always reserves the full
  14-floor volume so growth never rescales the map.
- Floors are stacked blocks with a setback **per floor** and a bright cornice between floors, so
  five releases read as five distinct bands without text. Each floor band is ≥8 viewBox units
  (~10.5 CSS px at 1600×1000); each rendered floor group carries `data-floor`; tests assert the
  group count for 0/1/5/9/14 and the rise/width pattern.
- 0 releases = cleared site (dashed footprint, crane, "SITE CLEARED"); each completed release
  adds a floor with lit windows and a brief fade-in (`.ft-floor-rise`, disabled under reduced
  motion). The newest floor is highlighted; a finished tower gets a roof cap.
- The tower crane is only drawn while a release is genuinely in `deploy`/`production`; the
  scaffolding stays as a quiet construction hint until the tower reaches its cap. There is no
  perpetual animation.
- One plate only, `SITE CLEARED` (0 releases) or `PRODUCT · N RELEASES`, set in 11 u text. The
  collision pass reserves the widest variant and anchors the plate's right edge 6–8 u from the
  foundation silhouette (short leader to the base); the drawn rect hugs the actual text, so it is
  never truncated and never floats. The map HUD shows `Product tower · N floors` next to the
  legend.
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
- Depth order: backdrop/fillers, routes, buildings sorted by ground `y`, then trains sorted by
  `y`, so nearer objects paint last.
- Mobile: the SVG has no minimum width; the city fits the panel at 100% (no clipped buildings,
  no page overflow). Zoom above 100% pans inside the map panel only.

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

## City3D renderer (WebGL)

`src/renderers/city3d/` implements the same `WorkflowRendererProps` with three.js +
`@react-three/fiber` and `@react-three/drei`. It is the default map; the SVG city above remains the
2D view and the automatic fallback.

- **Scene**: perspective camera (35° fov, 38° elevation, plan fit with a 15% margin and a slightly
  lowered target so the city fills the frame) with damped `OrbitControls` (bounded
  distance/polar). Low-poly lighting: a low key directional 3.5 (2048 shadow map ±900, bias
  −0.0001) from [900, 300, 450], fill 0.6, rim 1.0, ambient 0.15, a light PMREM
  `RoomEnvironment` IBL, ACES 1.25, fog and a CSS vignette. `frameloop` pauses in 2D;
  `?shadows=0` disables cast + fake shadows for the pixel-diff check.
- **Districts**: procedural low-poly volumes with **explicit per-face vertex tones** (top 1.0,
  front 0.94, sides 0.6–0.86, bottom 0.36) multiplied by mid-high material colours (#64748b /
  #94a3b8 / #475569 / #7c6f5a), roughness 0.55 / metalness 0.1, `Edges` outlines, offset fake AO
  ellipses, contrasted plinths (#334155) and per-kind roofs (warehouse + gable, factory + sawtooth
  + chimneys, glazed lab, vault + watchtower, office tower, civic hall with columns, logistics hub
  with canopy, product tower). Filler blocks and a distant skyline are instanced and
  non-interactive. Windows are emissive cyan/amber bands driven by real stage activity.
- **Tracks and trains**: each workflow route becomes a Catmull-Rom curve at rail height; two
  metallic tube rails (#64748b, metalness 0.7) plus instanced sleepers on a #182231 ballast,
  coral dashed recovery routes and switch markers where a district has more than one forward
  route. Trains render at 2.16× in the city (1.6× in the studio) with a soft additive
headlight glow and **uniform 0.55-radius wheels** (gauge ±1.28, half hidden by
  the chassis and side skirts): a long, low 8×3×3 locomotive with sloped nose, raised rear cab
  with two emissive windows, a thick tall stack on the hood, twin headlights, couplers and two
  bogies at ±2.4, plus 2–4 6×2.6 wagons with axles at ±1.9, corrugated containers, door panels
  and offset contact shadows, positioned by `getPointAt` from the simulation clock.
- **Product tower**: `floors = min(14, completed)`, stepped volumes with cornices, emissive bands,
  a roof cap and a crane only while a release is in `deploy`/`production`.
- **Labels**: no persistent train ids. `RUN-####` appears only on hover or for the selected train
  (which always keeps its label); there is a single `PRODUCT · N RELEASES` / `SITE CLEARED` plate.
  Labels are DOM elements projected from 3D anchors every frame (no React portals), so they stay
  upright, are cheap and never race unmounts.
- **Interaction/accessibility**: raycast click on trains/buildings, hover cursor, canvas
  `aria-label`, and a screen-reader list of real buttons for every district and train
  (Enter/Space select). Reduced motion disables damping and decorative lights; trains still move
  because motion derives from `simTime`.
- **Fallback**: `supportsWebGL()` probe plus a `CanvasBoundary`; without WebGL the SVG map renders
  and a discreet notice explains why. The 3D bundle is lazy-loaded (`City3D-*.js` chunk) so the 2D
  path never pays for three.js.
- **Zoom**: the HUD zoom level maps to a camera dolly around the orbit target (perspective-correct,
  no scene scaling).

`?debug=1` hides the HUD and labels for clean captures; `?debug=1&zoom=1.8` also dollies the
camera; `?debug=train` opens a standalone train studio (neutral background, IBL, three-quarter
camera auto-fitted to the train's world bounding box with a 15% margin) and
`?debug=train&view=side` an orthographic side elevation using the same fit. The QA reads the
projected bbox: three-quarter 23.2–92.5% × 34.5–74.5%, side 7.5–92.5% × 31.4–68.6% of the canvas —
both inside the central 90% with zero clipping.
QA measures the map area's mean luminance (45–70 required) and near-black (<25%): 49.4 / 1.36% at
0 releases, 50.5 / 1.4% at five, 48.5 / 0.6% on mobile. Building/background contrast is 4.9:1
(WCAG relative luminance, p99 vs median). Shadows are verified by a pixel diff between
`?shadows=0` and the default: **mean |Δ| 2.21, max 214, 9.2% of pixels > 8 levels** (thresholds
≥2.0 and ≥8%).

Pure logic lives in `city3d/model.ts` (curve sampling, camera framing, consist colours, train
placement, floors) and is unit tested without WebGL.

## Adding another world

1. Create `src/renderers/<world>/` and implement the props contract.
2. Map workflow nodes to positions/geometry for that world.
3. Reuse `simTime` + transitions for movement; do not add a second clock.
4. Add a renderer switcher (not part of the MVP) and keep the engine untouched.
5. Run the same UI tests against accessible names and reduced motion.

Candidate worlds: factory floor, airport board, cloud city, technical topology. The contract is
intentionally small so these can be added without rewriting the engine.
