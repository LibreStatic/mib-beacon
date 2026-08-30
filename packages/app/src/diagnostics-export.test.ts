import { describe, expect, it } from 'vitest';
import { diagnosticSectionLabel, toggleDiagnosticSection } from './diagnostics-export';

describe('diagnostics export surface', () => {
  it('uses stable section labels and immutable selection toggles', () => {
    const selected = ['system', 'logs-redacted'] as const;
    expect(diagnosticSectionLabel('settings-redacted')).toBe('Settings (redacted)');
    expect(toggleDiagnosticSection(selected, 'system')).toEqual(['logs-redacted']);
    expect(toggleDiagnosticSection(selected, 'runtime-history')).toEqual([
      'system',
      'logs-redacted',
      'runtime-history',
    ]);
    expect(selected).toEqual(['system', 'logs-redacted']);
  });
});
