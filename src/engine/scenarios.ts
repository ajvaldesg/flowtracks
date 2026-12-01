/**
 * Predefined simulation scenarios.
 *
 * Scenarios are pure data: seeds, spawn cadence, duration scaling and failure
 * plans. The engine consumes them; the UI can launch any scenario manually.
 */
export interface SimulationScenario {
  id: string;
  name: string;
  description: string;
  seed: number;
  /** Multiplier applied to stage durations (1 = nominal). */
  durationScale: number;
  spawnCount: number;
  spawnIntervalMs: number;
  /** Remaining forced failures per stage id, consumed deterministically. */
  failurePlan?: Record<string, number>;
  approvalMode: 'auto' | 'manual';
  autoApproveDelayMs?: number;
  titles: string[];
  authors: string[];
  branches: string[];
  /** Per-spawn metadata merged into the execution (index-aligned with spawnCount). */
  spawnMetadata?: Array<Record<string, string>>;
}

const titles = [
  'feat(checkout): add idempotent payment intent',
  'fix(auth): rotate session tokens on privilege change',
  'feat(telemetry): emit stage duration metrics',
  'refactor(api): isolate provider adapters',
  'perf(build): cache dependency layer',
  'feat(ui): add approval audit trail',
  'chore(deps): refresh lockfile and audit',
  'feat(workflow): support conditional routes',
];

export const scenarios: SimulationScenario[] = [
  {
    id: 'happy-path',
    name: 'Happy path',
    description: 'One execution runs through every automated stage and reaches Production.',
    seed: 1042,
    durationScale: 0.8,
    spawnCount: 1,
    spawnIntervalMs: 0,
    approvalMode: 'auto',
    autoApproveDelayMs: 3800,
    titles,
    authors: ['A. Rivera', 'M. Chen', 'S. Okafor'],
    branches: ['feature/checkout-intents', 'fix/session-rotation', 'telemetry/stage-metrics'],
  },
  {
    id: 'docs-only',
    name: 'Docs-only bypass',
    description:
      'Two releases: the docs-only one takes the tests → review bypass and skips Security; the normal one is scanned.',
    seed: 3072,
    durationScale: 0.75,
    spawnCount: 2,
    spawnIntervalMs: 1600,
    approvalMode: 'auto',
    autoApproveDelayMs: 3000,
    titles: ['docs(guides): clarify provider setup', 'feat(billing): add usage export'],
    authors: ['A. Rivera', 'M. Chen'],
    branches: ['docs/provider-setup', 'feature/usage-export'],
    spawnMetadata: [{ docsOnly: 'true' }, {}],
  },
  {
    id: 'build-retry',
    name: 'Build failure + retry',
    description:
      'The first Build attempt fails, the train returns through the retry track and succeeds.',
    seed: 2048,
    durationScale: 0.9,
    spawnCount: 1,
    spawnIntervalMs: 0,
    failurePlan: { build: 1 },
    approvalMode: 'auto',
    autoApproveDelayMs: 3200,
    titles,
    authors: ['A. Rivera', 'M. Chen'],
    branches: ['feature/build-cache'],
  },
  {
    id: 'security-rejection',
    name: 'Security rejection',
    description:
      'Security rejects the build; the execution returns to Build before advancing again.',
    seed: 3141,
    durationScale: 0.85,
    spawnCount: 1,
    spawnIntervalMs: 0,
    failurePlan: { security: 1 },
    approvalMode: 'auto',
    autoApproveDelayMs: 3200,
    titles,
    authors: ['S. Okafor', 'M. Chen'],
    branches: ['fix/secret-scanning'],
  },
  {
    id: 'changes-requested',
    name: 'Changes requested',
    description: 'Code review requests changes and the execution re-enters Build.',
    seed: 4096,
    durationScale: 0.85,
    spawnCount: 1,
    spawnIntervalMs: 0,
    failurePlan: { review: 1 },
    approvalMode: 'auto',
    autoApproveDelayMs: 3200,
    titles,
    authors: ['A. Rivera', 'S. Okafor'],
    branches: ['refactor/provider-adapters'],
  },
  {
    id: 'waiting-approval',
    name: 'Waiting for human approval',
    description: 'An execution parks at the Human Station until an operator decides.',
    seed: 5120,
    durationScale: 0.55,
    spawnCount: 1,
    spawnIntervalMs: 0,
    approvalMode: 'manual',
    titles,
    authors: ['M. Chen'],
    branches: ['feat/approval-audit'],
  },
  {
    id: 'deployment-failure',
    name: 'Deployment failure + retry',
    description: 'The first deployment fails, retries on the deploy track and completes.',
    seed: 6144,
    durationScale: 0.9,
    spawnCount: 1,
    spawnIntervalMs: 0,
    failurePlan: { deploy: 1 },
    approvalMode: 'auto',
    autoApproveDelayMs: 3000,
    titles,
    authors: ['S. Okafor'],
    branches: ['fix/rolling-deploy'],
  },
  {
    id: 'concurrent',
    name: 'Multiple concurrent executions',
    description: 'Five executions enter the pipeline with staggered departures.',
    seed: 7168,
    durationScale: 1,
    spawnCount: 5,
    spawnIntervalMs: 2200,
    approvalMode: 'auto',
    autoApproveDelayMs: 4200,
    titles,
    authors: ['A. Rivera', 'M. Chen', 'S. Okafor', 'J. Park'],
    branches: [
      'feature/checkout-intents',
      'fix/session-rotation',
      'telemetry/stage-metrics',
      'refactor/provider-adapters',
      'feat/approval-audit',
    ],
  },
  {
    id: 'bottleneck',
    name: 'Bottleneck at Automated Tests',
    description: 'Four slow executions queue behind the Automated Tests stage.',
    seed: 8192,
    durationScale: 1.7,
    spawnCount: 4,
    spawnIntervalMs: 900,
    failurePlan: {},
    approvalMode: 'auto',
    autoApproveDelayMs: 3000,
    titles,
    authors: ['A. Rivera', 'M. Chen', 'S. Okafor', 'J. Park'],
    branches: [
      'perf/test-sharding',
      'perf/parallel-suites',
      'perf/cache-layer',
      'perf/runner-pool',
    ],
  },
];

export const defaultScenarioId = 'concurrent';

export function getScenario(id: string): SimulationScenario {
  return (
    scenarios.find((scenario) => scenario.id === id) ??
    scenarios.find((s) => s.id === defaultScenarioId)!
  );
}
