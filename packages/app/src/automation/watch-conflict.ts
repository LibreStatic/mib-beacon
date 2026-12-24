import type { PollWatch } from '@mibbeacon/core/client';

/** Every field the watch editor can change. */
export function watchConfiguration(watch: PollWatch): string {
  return JSON.stringify([
    watch.seriesId,
    watch.name,
    watch.operator ?? null,
    watch.threshold ?? null,
    watch.thresholdMode ?? null,
    watch.onEnterActions ?? [],
    watch.onClearActions ?? [],
  ]);
}

export type WatchConflict = 'none' | 'changed' | 'removed';

/**
 * Compares the watch the draft was started from with the stored one. Samples and
 * breach state change all the time and are not conflicts.
 */
export function watchConflict(
  baseline: PollWatch | null,
  stored: readonly PollWatch[],
): WatchConflict {
  if (!baseline) return 'none';
  const current = stored.find((item) => item.id === baseline.id);
  if (!current) return 'removed';
  return watchConfiguration(current) === watchConfiguration(baseline) ? 'none' : 'changed';
}
