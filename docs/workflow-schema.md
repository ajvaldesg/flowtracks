# Workflow schema

Workflows are data. A validated `WorkflowDefinition` is the only input the engine and renderer
need; no stage names are hard-coded outside `src/config/defaultWorkflow.ts`.

## TypeScript shape

```ts
interface WorkflowDefinition {
  id: string;
  name: string;
  version: string;
  description?: string;
  startNodeId?: string; // defaults to the first queue node
  nodes: WorkflowNode[];
  routes: WorkflowRoute[];
}

interface WorkflowNode {
  id: string;
  label: string;
  type: 'queue' | 'automated' | 'human' | 'terminal';
  description?: string;
  durationRange?: [number, number]; // ms, inclusive, used by the simulation
  maxRetries?: number; // default 2
  failureProbability?: number; // 0..1, optional deterministic-random failures
  deployment?: boolean; // emits deployment.* events and labels the stage as deploy
  lane?: number; // optional renderer grouping hint
}

interface WorkflowRoute {
  id: string;
  from: string;
  to: string;
  condition:
    'start' | 'success' | 'failure' | 'retry' | 'approved' | 'rejected' | 'changes_requested';
  label?: string;
}
```

## Validation rules

`validateWorkflow(definition)` checks:

1. `id`, `name`, `version` are non-empty strings.
2. At least one node and one route.
3. Node ids are unique; labels exist; `type` is one of the four values.
4. `durationRange` is finite, non-negative and ordered.
5. `failureProbability` is within `[0, 1]`.
6. Route ids are unique; endpoints reference known nodes.
7. Self-loops require the `retry` condition.
8. `startNodeId` (or a queue node) exists and resolves.

Invalid definitions are rejected by the store and by the `SimulationEngine` constructor.

## Routing semantics

| Condition           | Chosen when                             |
| ------------------- | --------------------------------------- |
| `start`             | Leaving the queue/start node            |
| `success`           | Stage passed                            |
| `failure`           | Stage failed and a failure route exists |
| `retry`             | Self-retry (e.g. build, deploy)         |
| `approved`          | Human approval approved                 |
| `rejected`          | Human approval rejected                 |
| `changes_requested` | Review/approval requests changes        |

Recovery lookup order on failure: `failure` → `retry` → `changes_requested`. If none exists or
the node's `maxRetries` is exhausted, the execution fails.

Approval decisions look up the exact condition; a missing route fails the execution with a clear
event. Pending approvals never time out in the MVP.

## Default workflow

`src/config/defaultWorkflow.ts` implements:

```
Depot → Specification → Build → Automated Tests → Security → Code Review
      → Human Approval → Deploy → Production
```

Recovery tracks:

- Build retry → Build
- Tests failure → Build
- Security rejection → Build
- Code review changes → Build
- Human rejection/changes → Code Review
- Deploy retry → Deploy

## Adding a workflow

1. Copy `defaultWorkflow` and change ids/labels/durations.
2. Validate it (`validateWorkflow`) and add it to `workflowStore.definitions`.
3. Call `simulationStore.reloadWorkflow()` after setting the active definition.
4. Unknown node ids render through the generic serpentine layout.

Keep node ids stable: they are the join key for events, routes and provider mappings.
