# Azure DevOps Pipelines adapter (future)

This folder is documentation-only in the MVP. No Azure credentials or
organisation data are present.

## Planned normalisation

| Azure DevOps concept           | Internal event                                                 |
| ------------------------------ | -------------------------------------------------------------- |
| `build.queued`                 | `execution.created`                                            |
| `build.started`                | `execution.started`                                            |
| timeline `Stage`/`Job` started | `stage.started`                                                |
| timeline record succeeded      | `stage.completed`                                              |
| timeline record failed         | `stage.failed`                                                 |
| approvals / checks API         | `approval.requested`, `approval.approved`, `approval.rejected` |
| `build.completed`              | `execution.completed` / `execution.failed`                     |

Mapping rules:

- Azure stage and job names vary by team; require an explicit name → node id map
  and validate it against the `WorkflowDefinition` before emitting events.
- Keep `buildId`, `timelineId`, `project`, `definitionId` and URLs inside
  `event.metadata`.
- Use a backend proxy with a scoped PAT or managed identity; never ship tokens to
  the browser.
- Azure can emit duplicate timeline updates. De-duplicate by timeline record id
  before normalising.
