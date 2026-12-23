import { describe, expect, it } from 'vitest';
import {
  PREFERENCE_CATALOG,
  settingsBackedPreferenceIds,
  type PreferenceCatalogEntry,
} from './settings-preference-catalog';

function assertPreferenceCatalogCoverage(entries: readonly PreferenceCatalogEntry[]): void {
  const ids = new Set<string>();
  for (const entry of entries) {
    if (ids.has(entry.id)) throw new Error(`Duplicate preference catalog id: ${entry.id}`);
    ids.add(entry.id);
    if (!entry.rationale.trim()) throw new Error(`Missing rationale for ${entry.id}`);
    if (entry.classification === 'settings-backed' && !entry.settingsSection) {
      throw new Error(`Settings-backed preference ${entry.id} needs a settingsSection`);
    }
  }
}

describe('settings preference catalog', () => {
  it('classifies recurring user-facing preferences with a settings exposure decision', () => {
    expect(() => assertPreferenceCatalogCoverage(PREFERENCE_CATALOG)).not.toThrow();
    expect(settingsBackedPreferenceIds(PREFERENCE_CATALOG)).toEqual(
      expect.arrayContaining([
        'appearance.theme-mode',
        'notifications.trap-rules',
        'layout.split-panes',
        'activity.packet-retention',
      ]),
    );
  });
});
