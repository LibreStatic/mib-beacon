import { describe, expect, it } from 'vitest';
import { buildWatchAutomationRuns, type WatchActionTransition } from './watch-actions';

const transition: WatchActionTransition = {
  watch: { id: 'watch-1', name: 'CPU', seriesId: 'series-1', operator: '>', threshold: 80 },
  transition: 'entered',
  sample: { sampledAt: 10, rawValue: '91', value: 91 },
  actions: [
    { id: 'notify-1', kind: 'notify', titleTemplate: '{{watch.name}} {{watch.transition}}', bodyTemplate: '{{watch.value}}' },
    { id: 'disabled', kind: 'sound', enabled: false, soundId: 'beep', repeat: 1 },
  ],
};

describe('watch transition actions', () => {
  it('creates edge-triggered runs with only rendered watch data', () => {
    const result = buildWatchAutomationRuns(transition);
    expect(result.errors).toEqual([]);
    expect(result.runs).toMatchObject([{
      trigger: { kind: 'watch-transition', watchId: 'watch-1', transition: 'entered' },
      actionId: 'notify-1',
      snapshot: { title: 'CPU entered', body: '91' },
    }]);
    expect(JSON.stringify(result.runs)).not.toContain('beep');
  });

  it('isolates invalid templates and supports the cleared edge', () => {
    const result = buildWatchAutomationRuns({
      ...transition,
      transition: 'cleared',
      sample: { sampledAt: 20, rawValue: '40', value: 40 },
      actions: [{ id: 'bad', kind: 'notify', titleTemplate: '{{trap.oid}}', bodyTemplate: 'x' }],
    });
    expect(result.runs).toEqual([]);
    expect(result.errors).toEqual([expect.objectContaining({ watchId: 'watch-1', actionId: 'bad' })]);
  });
});
