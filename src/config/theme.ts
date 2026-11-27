import type { ExecutionStatus, StageStatus } from '../domain/execution';

export const theme = {
  background: '#05080f',
  surface: '#0a1220',
  surfaceRaised: '#0e1728',
  border: '#1c2a42',
  grid: '#12203a',
  textPrimary: '#e6edf7',
  textSecondary: '#8fa3bf',
  textMuted: '#5b6f8c',
  accent: '#22d3ee',
  accentDim: '#0e7490',
  success: '#34d399',
  warning: '#fbbf24',
  danger: '#fb7185',
  queued: '#a78bfa',
  inactive: '#475569',
} as const;

export const executionStatusMeta: Record<
  ExecutionStatus,
  { label: string; color: string; glyph: string }
> = {
  queued: { label: 'Queued', color: theme.queued, glyph: '◆' },
  running: { label: 'Running', color: theme.accent, glyph: '●' },
  waiting: { label: 'Waiting for human', color: theme.warning, glyph: '▲' },
  blocked: { label: 'Blocked', color: theme.inactive, glyph: '⏸' },
  retrying: { label: 'Retrying', color: theme.warning, glyph: '↺' },
  failed: { label: 'Failed', color: theme.danger, glyph: '✕' },
  completed: { label: 'Completed', color: theme.success, glyph: '✓' },
  cancelled: { label: 'Cancelled', color: theme.inactive, glyph: '–' },
};

export const stageStatusMeta: Record<StageStatus, { label: string; color: string; glyph: string }> =
  {
    pending: { label: 'Pending', color: theme.textMuted, glyph: '·' },
    queued: { label: 'Queued', color: theme.queued, glyph: '◆' },
    running: { label: 'Active', color: theme.accent, glyph: '●' },
    waiting: { label: 'Awaiting approval', color: theme.warning, glyph: '▲' },
    failed: { label: 'Failed', color: theme.danger, glyph: '✕' },
    passed: { label: 'Passed', color: theme.success, glyph: '✓' },
    skipped: { label: 'Skipped', color: theme.inactive, glyph: '–' },
  };

/** Environment selector is presentational in the MVP; it only labels the demo data. */
export const ENVIRONMENTS = ['Demo', 'Development', 'QA', 'Production'] as const;
export type EnvironmentName = (typeof ENVIRONMENTS)[number];

export const SPEEDS = [0.5, 1, 2, 4] as const;
export type SimulationSpeed = (typeof SPEEDS)[number];
