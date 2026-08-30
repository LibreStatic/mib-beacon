import { describe, expect, it } from 'vitest';
import { buildEngineCapabilities } from '../api/engine-api';
import { CANARY_DIAGNOSTIC_INPUT, DIAGNOSTIC_CANARIES } from './canary-fixtures';
import { collectDiagnostics, createDefaultDiagnosticCollectors, type DiagnosticSnapshot } from './collectors';
import { scanForCanaries } from './redaction';

const snapshot: DiagnosticSnapshot = {
  engine: { platform: 'node', host: 'desktop-embedded', engineVersion: '0.6.0', netSnmpVersion: '3.26.3' },
  capabilities: buildEngineCapabilities({
    host: 'desktop-embedded',
    commands: { run: async () => ({ exitCode: 0, stdout: '', stderr: '', timedOut: false }) },
  }),
  settings: CANARY_DIAGNOSTIC_INPUT.settings,
  database: { schemaVersion: 12, tables: { traps: 2, automation_runs: 4 } },
  runtimeHistory: { automation: { queued: 1, succeeded: 3 } },
  logs: [{ id: 'log-1', timestamp: 1, level: 'error', message: 'password=auth-password-value' }],
};

describe('diagnostic collectors', () => {
  it('collects only bounded, redacted sections', async () => {
    const result = await collectDiagnostics({ snapshot });
    const serialized = JSON.stringify(result);
    expect(scanForCanaries(serialized, DIAGNOSTIC_CANARIES)).toEqual([]);
    expect(result.sections.map(({ id }) => id)).toEqual(createDefaultDiagnosticCollectors().map(({ id }) => id));
    expect(result.sections.every((section) => section.value !== undefined || section.error)).toBe(true);
  });

  it('isolates collector failures and timeouts', async () => {
    const result = await collectDiagnostics(
      { snapshot },
      {
        timeoutMs: 5,
        collectors: [
          { id: 'system', maxBytes: 1000, collect: () => new Promise(() => undefined) },
          { id: 'capabilities', maxBytes: 1000, collect: () => ({ okay: true }) },
        ],
      },
    );
    expect(result.sections[0]?.error).toContain('timed out');
    expect(result.sections[1]?.value).toEqual({ okay: true });
  });

  it('does not emit oversized arbitrary data', async () => {
    const result = await collectDiagnostics(
      { snapshot },
      { collectors: [{ id: 'system', maxBytes: 32, collect: () => ({ huge: 'x'.repeat(10_000) }) }] },
    );
    expect(result.sections[0]?.truncated).toBe(true);
    expect(JSON.stringify(result.sections[0]?.value)).not.toContain('x'.repeat(100));
  });

  it('redacts identifiers flattened into unstructured log text', async () => {
    const result = await collectDiagnostics({
      snapshot: { ...snapshot, logs: [{ id: 'log-2', timestamp: 2, level: 'error', message: 'contact alice@example.test at 2001:db8::77' }] },
    });
    expect(JSON.stringify(result)).not.toContain('alice@example.test');
    expect(JSON.stringify(result)).not.toContain('2001:db8::77');
  });
});
