import { describe, expect, it, vi } from 'vitest';
import { unzipSync } from 'fflate';
import { createNodeFileStore } from '@mibbeacon/transport/node';
import { buildEngineCapabilities } from '../api/engine-api';
import { CANARY_DIAGNOSTIC_INPUT, DIAGNOSTIC_CANARIES } from './canary-fixtures';
import { DiagnosticsService } from './service';
import { scanForCanaries } from './redaction';

function service() {
  const files = createNodeFileStore('/tmp/mibbeacon-diagnostic-test');
  return {
    files,
    instance: new DiagnosticsService({
      files,
      now: () => 1_700_000_000_000,
      snapshot: async () => ({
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
      }),
    }),
  };
}

describe('diagnostic bundle service', () => {
  it('requires the exact preview revision and creates a canary-free local ZIP', async () => {
    const { instance, files } = service();
    const preview = await instance.preview();
    await expect(
      instance.create({ previewRevision: 'stale', include: ['system'] }),
    ).rejects.toThrow(/preview expired/i);
    const artifact = await instance.create({
      previewRevision: preview.revision,
      include: ['system', 'settings-redacted', 'logs-redacted'],
      userNote: 'please inspect community=super-secret-community',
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
    instance.dispose(artifact.id);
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
