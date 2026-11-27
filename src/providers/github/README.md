# GitHub Actions adapter (future)

This folder is intentionally documentation-only in the MVP. No GitHub API calls,
tokens or repository data are present.

## Planned normalisation

| GitHub Actions concept      | Internal event                                  |
| --------------------------- | ----------------------------------------------- |
| `workflow_run.queued`       | `execution.created`                             |
| `workflow_run.in_progress`  | `execution.started`                             |
| `job.started`               | `stage.started` (stageId = normalised job name) |
| `job.completed` (success)   | `stage.completed`                               |
| `job.completed` (failure)   | `stage.failed`                                  |
| `workflow_run.completed`    | `execution.completed` / `execution.failed`      |
| environment protection rule | `approval.requested`                            |

Mapping rules:

- Normalise job names to workflow node ids with a configurable map. Never write
  GitHub-specific fields into the core event model; keep `run_id`, `job_id`,
  `html_url`, `head_sha` etc. inside `event.metadata`.
- `correlationId` = workflow run id.
- Timestamps must be converted to the simulation/provider clock in milliseconds.
- Provider credentials belong in a backend service that proxies webhooks. The
  frontend must never hold a GitHub token.

## Contract

Implement `ProviderAdapter` from `src/providers/types.ts`, register it in a
provider registry, and let the simulation/event stores consume normalised
events. The renderer requires no changes.
