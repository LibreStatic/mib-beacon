import { describe, expect, it } from 'vitest';
import { CANARY_DIAGNOSTIC_INPUT, DIAGNOSTIC_CANARIES } from './canary-fixtures';
import { assertNoCanaries, redactDiagnostics, scanForCanaries } from './redaction';

describe('diagnostic redaction', () => {
  it('redacts structured secrets and identifiers by category', () => {
    const result = redactDiagnostics(CANARY_DIAGNOSTIC_INPUT);
    const serialized = JSON.stringify(result.value);
    expect(scanForCanaries(serialized, DIAGNOSTIC_CANARIES)).toEqual([]);
    expect(result.value).toMatchObject({
      settings: { community: '[REDACTED:secret]', password: '[REDACTED:secret]' },
      network: { sourceAddress: '[REDACTED:network]', mac: '[REDACTED:network]' },
      filesystem: { path: '[REDACTED:filesystem]' },
      identity: { username: '[REDACTED:identity]' },
      command: { command: '[REDACTED:command]' },
      safe: { version: '0.6.0', count: 3 },
    });
    expect(result.counts.secret).toBeGreaterThan(0);
    expect(result.counts.network).toBeGreaterThan(0);
  });

  it('allows explicit per-category identifier opt-ins without allowing secret opt-out', () => {
    const result = redactDiagnostics(CANARY_DIAGNOSTIC_INPUT, {
      preserve: { network: true, filesystem: true, identity: true },
    });
    expect(JSON.stringify(result.value)).toContain('192.0.2.77');
    expect(JSON.stringify(result.value)).toContain('/home/alice/private-mib.txt');
    expect(result.value.settings.community).toBe('[REDACTED:secret]');
  });

  it('fails the final export canary scan', () => {
    expect(() => assertNoCanaries('safe text', DIAGNOSTIC_CANARIES)).not.toThrow();
    expect(() => assertNoCanaries('contains super-secret-community', DIAGNOSTIC_CANARIES)).toThrow(
      'Diagnostic redaction canary survived',
    );
  });
});
