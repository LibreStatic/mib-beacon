import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CISCO_SNAPSHOT_PREFERENCES,
  DEFAULT_SWITCH_MAP_PREFERENCES,
  readCiscoSnapshotPreferences,
  readSwitchMapPreferences,
} from './store';

describe('switch mapper preferences', () => {
  it('uses safe defaults for missing or invalid storage', () => {
    expect(readSwitchMapPreferences(null)).toEqual(DEFAULT_SWITCH_MAP_PREFERENCES);
    expect(readSwitchMapPreferences('{not-json')).toEqual(DEFAULT_SWITCH_MAP_PREFERENCES);
  });

  it('clamps persisted bounds and preserves the low-confidence opt-out', () => {
    expect(
      readSwitchMapPreferences(
        JSON.stringify({
          maxRows: 999_999,
          staleEvidenceThresholdMs: -10,
          snapshotRetention: 0,
          includeLowConfidence: false,
        }),
      ),
    ).toEqual({
      maxRows: 100_000,
      staleEvidenceThresholdMs: 0,
      snapshotRetention: 1,
      includeLowConfidence: false,
    });
  });
});

describe('Cisco snapshot preferences', () => {
  it('clamps limits and filters unknown section names', () => {
    expect(
      readCiscoSnapshotPreferences(
        JSON.stringify({
          enabledSections: ['cpu', 'not-a-section', 'cpu'],
          maxRows: 999_999,
          sectionTimeoutMs: 1,
          snapshotRetention: 0,
          includeRawOids: false,
          volatileDiffThreshold: 101,
        }),
      ),
    ).toEqual({
      enabledSections: ['cpu'],
      maxRows: 100_000,
      sectionTimeoutMs: 1_000,
      snapshotRetention: 1,
      includeRawOids: false,
      volatileDiffThreshold: 100,
    });
    expect(readCiscoSnapshotPreferences(null)).toEqual(DEFAULT_CISCO_SNAPSHOT_PREFERENCES);
  });
});
