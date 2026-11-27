# Roadmap

## Delivered in the MVP

- Deterministic simulation engine with seeds, pause/resume, speed, retries and human gates.
- Data-driven workflow + event model + replay reconstruction.
- Original SVG railroad renderer with accessible stations, trains, tracks and workers.
- Dashboard: metrics, live feed with filters, details drawer, approval panel, history, scenarios.
- Tests for domain, engine, replay, filtering, UI accessibility and layout geometry.
- Documentation of the architecture, event model, schema and renderer contract.

## Next: real telemetry

1. **Backend provider proxy**
   - GitHub Actions, Azure DevOps first; OAuth/PAT stays server-side.
   - Normalise to `WorkflowEvent`; expose REST/SSE to the frontend.
2. **Provider registry**
   - Multiple adapters, connection health, per-provider workflow discovery.
3. **OpenTelemetry / AI agent telemetry**
   - Map spans/tool calls to stages and events; keep attributes in metadata.
4. **Application Insights**
   - Query failures/latency and correlate deployment events.

## Next: product depth

- Persist runs and events (Postgres or similar) with search.
- Event-log scrubbing replay and export.
- Multi-workflow switching and a workflow import editor with validation feedback.
- Real approval workflow: identity, roles, audit trail, comments, notifications.
- Alerting on bottlenecks/SLA breaches.
- Compare runs, stage duration distributions and failure heatmaps.

## Next: visual worlds

- Factory renderer (stations → machines, trains → pallets).
- Airport renderer (gates, runways, departures).
- Cloud city / topology renderer for architectures.
- Optional 2.5D layer only if SVG proves insufficient; document the decision.

## Engineering follow-ups

- Incremental snapshot diffing if execution counts grow beyond dozens.
- Web Worker for very large event logs.
- Visual regression tests for the map at fixed seeds.
- Storybook or a component gallery for UI states.
- Internationalisation (UI copy currently English).
