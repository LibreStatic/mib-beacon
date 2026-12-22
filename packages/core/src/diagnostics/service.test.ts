import { createHash } from 'node:crypto';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { unzipSync } from 'fflate';
import { createNodeFileStore } from '@mibbeacon/transport/node';
import { buildEngineCapabilities } from '../api/engine-api';
import { CANARY_DIAGNOSTIC_INPUT, DIAGNOSTIC_CANARIES } from './canary-fixtures';
import { DIAGNOSTICS_RETENTION_MS, DiagnosticsService } from './service';
import { collectDiagnostics, type DiagnosticSnapshot } from './collectors';
import { scanForCanaries } from './redaction';

function service() {
  const files = createNodeFileStore('/tmp/mibbeacon-diagnostic-test');
  const snapshot: () => Promise<DiagnosticSnapshot> = async () => ({
        engine: {
          platform: 'node',
          host: 'cli-local',
          engineVersion: '0.6.0',
          netSnmpVersion: '3.26.3',
        },
        capabilities: buildEngineCapabilities({
          host: 'cli-local',
          commands: { run: async () => ({ exitCode: 0 }) },
        }),
        settings: CANARY_DIAGNOSTIC_INPUT.settings,
        database: { schemaVersion: 14, tables: { traps: 2 } },
        logs: [{ id: 'log-1', timestamp: 1, level: 'error', message: 'Bearer diagnostic-token' }],
      });
  return {
    files,
    snapshot,
    instance: new DiagnosticsService({
      files,
      sha256: (data) => new Uint8Array(createHash('sha256').update(data).digest()),
      now: () => 1_700_000_000_000,
      snapshot,
    }),
  };
}

describe('diagnostic bundle service', () => {
  it('purges bundles left behind for longer than the retention period', async () => {
    const files = createNodeFileStore(await mkdtemp(join(tmpdir(), 'mibbeacon-retention-')));
    let now = 1_700_000_000_000;
    const create = () =>
      new DiagnosticsService({
        files,
        sha256: (data) => new Uint8Array(createHash('sha256').update(data).digest()),
        now: () => now,
        snapshot: service().snapshot,
      });
    const first = create();
    const preview = await first.preview();
    const artifact = await first.create({ previewRevision: preview.revision, include: ['system'] });
    const path = files.join(files.dataDir(), artifact.fileName);
    now += DIAGNOSTICS_RETENTION_MS + 1;
    create();
    await vi.waitFor(async () => expect(await files.exists(path)).toBe(false));
  });

  it('keeps the newest log entries when the log section exceeds its limit', async () => {
    const logs = Array.from({ length: 2_000 }, (_, index) => ({
      id: `log-${index}`,
      timestamp: index,
      level: 'info' as const,
      message: 'x'.repeat(200),
    }));
    const { sections } = await collectDiagnostics({
      snapshot: { ...(await service().snapshot()), logs },
    });
    const section = sections.find(({ id }) => id === 'logs-redacted')!;
    const kept = section.value as { id: string }[];
    expect(section.truncated).toBe(true);
    expect(section.byteLength).toBeLessThanOrEqual(256 * 1024 + 2_000);
    expect(kept.at(-1)!.id).toBe('log-1999');
    expect(kept.length).toBeGreaterThan(500);
  });

  it('requires the exact preview revision and creates a canary-free local ZIP', async () => {
    const { instance, files } = service();
    const userNote = 'please inspect community=super-secret-community';
    const preview = await instance.preview({ userNote });
    await expect(
      instance.create({ previewRevision: 'stale', include: ['system'] }),
    ).rejects.toThrow(/preview expired/i);
    const artifact = await instance.create({
      previewRevision: preview.revision,
      include: ['system', 'settings-redacted', 'logs-redacted'],
      userNote,
    });
    expect(artifact.fileName).toContain('mib-beacon-diagnostics-');
    expect(artifact.byteLength).toBeGreaterThan(0);
    const chunk = instance.readChunk(artifact.id, 0, artifact.byteLength);
    expect(chunk.done).toBe(true);
    const archive = await files.readBytes(files.join(files.dataDir(), artifact.fileName));
    const archiveFiles = unzipSync(archive);
    expect(
      scanForCanaries(
        Object.values(archiveFiles)
          .map((bytes) => new TextDecoder().decode(bytes))
          .join('\n'),
        DIAGNOSTIC_CANARIES,
      ),
    ).toEqual([]);
    await instance.dispose(artifact.id);
    expect(() => instance.readChunk(artifact.id, 0)).toThrow(/expired/i);
  });

  it('creates byte-identical local ZIPs without invoking network APIs', async () => {
    const { instance, files } = service();
    const preview = await instance.preview();
    const request = {
      previewRevision: preview.revision,
      include: ['system', 'settings-redacted'] as const,
    };
    const fetchSpy = vi.fn(() => {
      throw new Error('network access is forbidden in diagnostics tests');
    });
    const previousFetch = globalThis.fetch;
    globalThis.fetch = fetchSpy as typeof fetch;
    try {
      const first = await instance.create(request);
      const firstBytes = await files.readBytes(files.join(files.dataDir(), first.fileName));
      const second = await instance.create(request);
      const secondBytes = await files.readBytes(files.join(files.dataDir(), second.fileName));
      expect([...secondBytes]).toEqual([...firstBytes]);
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      globalThis.fetch = previousFetch;
    }
  });
});
