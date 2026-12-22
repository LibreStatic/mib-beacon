import type { AutomationRunState, AutomationAction, AutomationRun, AutomationTrigger } from '@mibbeacon/core/client';

const LABELS: Record<AutomationRunState, string> = {
  queued: 'Queued',
  running: 'Running',
  succeeded: 'Succeeded',
  failed: 'Failed',
  uncertain: 'Outcome unknown',
  cancelled: 'Cancelled',
};

export function automationRunStatusLabel(state: AutomationRunState): string {
  return LABELS[state]!;
}

export function automationRunStatusTone(
  state: AutomationRunState,
): 'muted' | 'active' | 'success' | 'error' | 'warning' {
  if (state === 'succeeded') return 'success';
  if (state === 'failed' || state === 'cancelled') return 'error';
  if (state === 'uncertain') return 'warning';
  if (state === 'running') return 'active';
  return 'muted';
}

export const RUN_STATES = [
  'queued',
  'running',
  'succeeded',
  'failed',
  'uncertain',
  'cancelled',
] as const satisfies readonly AutomationRunState[];

export interface RunFilter {
  state?: AutomationRunState;
  kind?: AutomationAction['kind'];
  trigger?: AutomationTrigger['kind'];
}

export function filterRuns(runs: readonly AutomationRun[], filter: RunFilter): AutomationRun[] {
  return runs.filter(
    (run) =>
      (!filter.state || run.state === filter.state) &&
      (!filter.kind || run.actionKind === filter.kind) &&
      (!filter.trigger || run.trigger.kind === filter.trigger),
  );
}
