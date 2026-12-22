import { describe, expect, it } from 'vitest';
import type { AutomationRun } from '@mibbeacon/core/client';
import {
  automationRunStatusLabel,
  automationRunStatusTone,
  filterRuns,
  type RunFilter,
} from './run-status';

describe('automation run status', () => {
  it('filters history by state, action kind and trigger together', () => {
    const run = (id: string, patch: Partial<AutomationRun>) =>
      ({
        id,
        state: 'failed',
        actionKind: 'email',
        trigger: { kind: 'trap-rule', trapId: 't', ruleId: 'r' },
        ...patch,
      }) as AutomationRun;
    const runs = [
      run('a', {}),
      run('b', { state: 'succeeded' }),
      run('c', { actionKind: 'notify' }),
      run('d', { trigger: { kind: 'watch-transition', watchId: 'w', transition: 'entered' } }),
    ];
    const ids = (filter: RunFilter) => filterRuns(runs, filter).map((item) => item.id);
    expect(ids({})).toEqual(['a', 'b', 'c', 'd']);
    expect(ids({ state: 'failed', kind: 'email', trigger: 'trap-rule' })).toEqual(['a']);
  });

  it('keeps uncertain distinct from failed', () => {
    expect(automationRunStatusLabel('uncertain')).toBe('Outcome unknown');
    expect(automationRunStatusTone('uncertain')).toBe('warning');
    expect(automationRunStatusTone('failed')).toBe('error');
  });
});
