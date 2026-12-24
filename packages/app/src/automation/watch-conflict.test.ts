import { describe, expect, it } from 'vitest';
import type { PollWatch } from '@mibbeacon/core/client';
import { watchConflict } from './watch-conflict';

const watch = {
  id: 'w1',
  seriesId: 's1',
  name: 'Load',
  operator: '>',
  threshold: 5,
  thresholdMode: 'value',
  breaching: false,
} as PollWatch;

describe('watch edit conflicts', () => {
  it('ignores sample and breach updates', () => {
    expect(watchConflict(watch, [{ ...watch, breaching: true }])).toBe('none');
    expect(watchConflict(null, [])).toBe('none');
  });

  it('reports a definition or action changed elsewhere, and a removal', () => {
    expect(watchConflict(watch, [{ ...watch, threshold: 9 }])).toBe('changed');
    expect(
      watchConflict(watch, [
        {
          ...watch,
          onEnterActions: [
            { id: 'a', kind: 'notify', enabled: true, titleTemplate: 't', bodyTemplate: 'b' },
          ],
        },
      ]),
    ).toBe('changed');
    expect(watchConflict(watch, [])).toBe('removed');
  });
});
