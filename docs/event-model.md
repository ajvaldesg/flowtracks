# Event model

`WorkflowEvent` is the single source of truth for activity. The renderer never invents events,
and replay reconstructs execution state from the log.

## Shape

```ts
interface WorkflowEvent {
  id: string; // EVT-<n>, stable within a run
  timestamp: number; // simulation clock in ms
  type: WorkflowEventType;
  executionId: string; // e.g. RUN-1042
  workflowId: string;
  stageId?: string; // node id when the event concerns a stage
  status: ExecutionStatus; // execution status at emission
  summary: string; // human-readable one-liner
  metadata: Record<string, string | number | boolean | undefined>;
  correlationId: string; // execution id today; provider run id later
}
```

## Types and lifecycle

| Event                  | Meaning                                 | Typical next                           |
| ---------------------- | --------------------------------------- | -------------------------------------- |
| `execution.created`    | Execution registered at the start node  | `execution.started`                    |
| `execution.started`    | Clock started; start stage begins       | `stage.started`                        |
| `stage.queued`         | Train en route / next stage reserved    | `stage.started`                        |
| `stage.started`        | Work began on a stage (attempt counted) | `stage.completed` / `stage.failed`     |
| `stage.completed`      | Stage passed                            | `stage.queued` (next)                  |
| `stage.failed`         | Stage failed with reason                | `stage.retrying` or `execution.failed` |
| `stage.retrying`       | Recovery route chosen; retry counted    | `stage.queued`                         |
| `approval.requested`   | Human gate reached; execution waits     | approval decision                      |
| `approval.approved`    | Operator approved                       | `stage.queued` (deploy)                |
| `approval.rejected`    | Operator rejected                       | `stage.queued` (review)                |
| `changes.requested`    | Operator requested changes              | `stage.queued` (review/build)          |
| `deployment.started`   | Deployment stage began                  | `deployment.completed`                 |
| `deployment.completed` | Deployment finished                     | `stage.queued` (production)            |
| `execution.completed`  | Arrived at a terminal node              | —                                      |
| `execution.failed`     | Retry limit exhausted or no route       | —                                      |

Events are ordered by simulation time. Ties are ordered by scheduling kind (spawn → arrival →
stage deadline → auto-approval) and then execution id.

## Status semantics

`WorkflowEvent.status` is the execution status at emission. During a failure the execution is
`retrying` even though the stage event is `stage.failed`; the feed uses both fields. Renderers
should prefer execution state for train colour and event type for feed colour.

Stage statuses are independent: `pending → queued → running → passed|failed`, with `waiting` for
human gates. A later successful retry overwrites `failed` with `passed`, while `attempts` and
`execution.retries` preserve history.

## Replay

`replayEvents(events)` folds the log into `WorkflowExecution` records:

- `execution.created` sets creation time and status.
- `stage.started` increments attempts and marks running.
- `stage.completed` / `deployment.completed` / `execution.completed` mark passes.
- `stage.failed`, `approval.rejected`, `changes.requested` mark failures.
- `stage.retrying` restores retry counts.
- Unknown executions and out-of-order timestamps are reported as `contradictions` rather than
  silently ignored.

Replay is used in tests to prove that live engine state and log-derived state agree. It is the
foundation for future event-log scrubbing and audit.

## Provider normalisation

Adapters must emit these types only:

- Provider run id → `correlationId` and `executionId` (prefixed if necessary).
- Provider stage/job names → `stageId` via an explicit map validated against the workflow.
- Provider-specific fields (`run_id`, `html_url`, `buildId`, `definitionId`, OTel span ids) →
  `metadata`.
- Timestamps → milliseconds on the active clock. For live providers, use epoch ms and configure
  the store clock accordingly.

## Guarantees and limits

- Event ids are unique within a run; across provider sources use `${provider}:${id}`.
- The log is append-only and immutable.
- No secrets or personal data belong in events.
- The MVP keeps the log in memory only; persistence is a roadmap item.
