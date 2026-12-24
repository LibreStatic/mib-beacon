import { describe, expect, it } from 'vitest';
import { canonicalizeJcs, InMemoryMibCache } from '@mibbeacon/resolver';
import { nodeStorageFactory } from '@mibbeacon/transport/node';
import { runMigrations } from './db/migrate';
import { MibPackStore } from './db/mib-pack-store';
import { sha256Utf8 } from './db/mib-workspace-store';
import { MibPackService, type PackInstallConsent } from './mib-pack-service';
import type { VerifiedPackManifest } from '@mibbeacon/resolver';

const content = 'FIXTURE-MIB DEFINITIONS ::= BEGIN\nfixtureRoot OBJECT IDENTIFIER ::= { iso 424242 }\nEND\n';
const manifest = {
  schemaVersion: 1 as const,
  publisher: 'fixture-publisher',
  keyId: 'fixture-2026',
  generatedAt: '2026-08-30T00:00:00Z',
  expiresAt: '2026-09-30T00:00:00Z',
  packs: [
    {
      id: 'fixture-pack',
      version: '1.0.0',
      displayName: 'Fixture pack',
      license: {
        name: 'Fixture license',
        url: 'https://publisher.example/license',
        redistributable: false,
      },
      downloadBytes: new TextEncoder().encode(content).byteLength,
      installedBytes: new TextEncoder().encode(content).byteLength,
      files: [
        {
          module: 'FIXTURE-MIB',
          url: 'https://publisher.example/mibs/FIXTURE-MIB.mib',
          sha256: sha256Utf8(content),
          bytes: new TextEncoder().encode(content).byteLength,
        },
      ],
    },
  ],
};

const verified: VerifiedPackManifest = {
  manifest,
  canonicalBytes: new TextEncoder().encode(canonicalizeJcs(manifest)),
  manifestBytes: new TextEncoder().encode(canonicalizeJcs(manifest)).byteLength,
  signature: new Uint8Array(64),
  publisher: manifest.publisher,
  keyId: manifest.keyId,
  keyFingerprint: 'sha256:fixture-key',
  sourceOrigin: 'https://publisher.example',
};

function fixture() {
  const db = nodeStorageFactory.open(':memory:');
  runMigrations(db);
  const store = new MibPackStore(db, () => 10_000);
  const cache = new InMemoryMibCache();
  const http = {
    fetch: async () => ({ status: 200, ok: true, headers: {}, text: content, bytes: content.length }),
  };
  const consent: PackInstallConsent = {
    confirmed: true,
    version: '1.0.0',
    licenseName: manifest.packs[0].license.name,
    licenseUrl: manifest.packs[0].license.url,
    licenseHash: sha256Utf8(JSON.stringify(manifest.packs[0].license)),
    downloadBytes: manifest.packs[0].downloadBytes,
    installedBytes: manifest.packs[0].installedBytes,
    consentVersion: 1,
  };
  return { db, store, cache, http, consent };
}

describe('MibPackService', () => {
  it('requires exact consent and activates a verified pack after download/hash/parse', async () => {
    const { db, store, cache, http, consent } = fixture();
    const events: string[] = [];
    const service = new MibPackService({
      store,
      cache,
      http,
      now: () => 10_000,
      parse: (files) => ({
        loaded: ['FIXTURE-MIB'],
        files: files.map(({ name }) => ({ name, status: 'ok' as const, modules: ['FIXTURE-MIB'], diagnostics: [] })),
        diagnostics: [],
      }),
    });
    await expect(service.install(verified, 'fixture-pack', { ...consent, version: '2.0.0' })).rejects.toMatchObject({ code: 'CONSENT_REQUIRED' });
    const installed = await service.install(verified, 'fixture-pack', consent, {
      onProgress: (progress) => events.push(progress.stage),
    });
    expect(installed.state).toBe('installed');
    expect(await cache.get('FIXTURE-MIB')).toMatchObject({ content, sourceId: 'pack:fixture-publisher/fixture-pack' });
    expect(events).toEqual(['queued', 'downloading', 'verifying', 'parsing', 'activating', 'completed']);
    db.close();
  });

  it('does not activate on a hash mismatch or cancellation', async () => {
    const mismatch = fixture();
    const tampered = 'X'.repeat(content.length);
    const badHttp = { fetch: async () => ({ status: 200, ok: true, headers: {}, text: tampered, bytes: tampered.length }) };
    const service = new MibPackService({ store: mismatch.store, cache: mismatch.cache, http: badHttp });
    await expect(service.install(verified, 'fixture-pack', mismatch.consent)).rejects.toMatchObject({ code: 'HASH_MISMATCH' });
    expect(await mismatch.cache.get('FIXTURE-MIB')).toBeUndefined();
    mismatch.db.close();

    const cancelled = fixture();
    const controller = new AbortController();
    controller.abort();
    const cancelledService = new MibPackService({ store: cancelled.store, cache: cancelled.cache, http: cancelled.http });
    await expect(cancelledService.install(verified, 'fixture-pack', cancelled.consent, { signal: controller.signal })).rejects.toMatchObject({ code: 'CANCELLED' });
    expect(await cancelled.cache.get('FIXTURE-MIB')).toBeUndefined();
    cancelled.db.close();
  });

  it('does not activate parser failures', async () => {
    const { db, store, cache, http, consent } = fixture();
    const service = new MibPackService({
      store,
      cache,
      http,
      parse: () => ({ loaded: [], files: [], diagnostics: [] }),
    });
    await expect(service.install(verified, 'fixture-pack', consent)).rejects.toMatchObject({ code: 'PARSER_REJECTED' });
    expect(await cache.get('FIXTURE-MIB')).toBeUndefined();
    db.close();
  });
});
