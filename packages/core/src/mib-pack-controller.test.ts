import { webcrypto } from 'node:crypto';
import { tmpdir } from 'node:os';
import { describe, expect, it } from 'vitest';
import { canonicalizeJcs } from '@mibbeacon/resolver';
import type { HttpClient, Transport } from '@mibbeacon/transport';
import { createNodeTransport } from '@mibbeacon/transport/node';
import type { ResolverPackOperationHandle } from './api/engine-api';
import { sha256Utf8 } from './db/mib-workspace-store';
import { createEngine } from './engine';

type Engine = ReturnType<typeof createEngine>;

const ORIGIN = 'https://publisher.example';
const MANIFEST_URL = `${ORIGIN}/manifest.json`;
const MODULE = `PACKED-MIB DEFINITIONS ::= BEGIN
IMPORTS enterprises FROM SNMPv2-SMI;
packedNode OBJECT IDENTIFIER ::= { enterprises 99123 }
END`;
const bytes = new TextEncoder().encode(MODULE).byteLength;

async function publisher(version = '1.0.0', keyId = 'fixture-2026') {
  const pair = (await webcrypto.subtle.generateKey({ name: 'Ed25519' }, true, [
    'sign',
    'verify',
  ])) as CryptoKeyPair;
  const publicKey = Buffer.from(await webcrypto.subtle.exportKey('raw', pair.publicKey));
  const manifest = {
    schemaVersion: 1,
    publisher: 'fixture-publisher',
    keyId,
    generatedAt: new Date(Date.now() - 60_000).toISOString(),
    expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
    packs: [
      {
        id: 'fixture-pack',
        version,
        displayName: 'Fixture pack',
        license: { name: 'Fixture license', url: `${ORIGIN}/license`, redistributable: false },
        downloadBytes: bytes,
        installedBytes: bytes,
        files: [
          {
            module: 'PACKED-MIB',
            url: `${ORIGIN}/PACKED-MIB.mib`,
            sha256: sha256Utf8(MODULE),
            bytes,
          },
        ],
      },
    ],
  };
  const signature = Buffer.from(
    await webcrypto.subtle.sign(
      { name: 'Ed25519' },
      pair.privateKey,
      new TextEncoder().encode(canonicalizeJcs(manifest)),
    ),
  ).toString('base64');
  const requested: string[] = [];
  const fetch: HttpClient['fetch'] = async ({ url }) => {
    requested.push(url);
    const text =
      url === MANIFEST_URL
        ? JSON.stringify({ ...manifest, signature })
        : url === `${ORIGIN}/PACKED-MIB.mib`
          ? MODULE
          : '';
    return {
      status: text ? 200 : 404,
      ok: Boolean(text),
      headers: {},
      text,
      bytes: new TextEncoder().encode(text).byteLength,
    };
  };
  return { publicKey: publicKey.toString('base64'), requested, fetch };
}

function engineWith(fetch: HttpClient['fetch']): Engine {
  const transport: Transport = {
    ...createNodeTransport({ host: 'cli-local', dataDir: tmpdir() }),
    http: { fetch },
  };
  return createEngine(transport, { dbPath: ':memory:' });
}

async function settle(engine: Engine, handle: ResolverPackOperationHandle) {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    const status = await engine.resolver.packs.status(handle.handleId, handle.generation);
    if (status && !['queued', 'running'].includes(status.state)) return status;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error('pack operation did not finish');
}

async function trust(engine: Engine, publicKey: string) {
  await engine.resolver.packs.addPublisher({
    publisher: 'fixture-publisher',
    keyId: 'fixture-2026',
    manifestUrl: MANIFEST_URL,
    publicKey,
    keyFingerprint: await engine.resolver.packs.fingerprint(publicKey),
  });
}

describe('vendor MIB packs through the engine', () => {
  it('contacts nothing before consent, then installs into and removes from the catalog', async () => {
    const fixture = await publisher();
    const engine = engineWith(fixture.fetch);
    const packs = engine.resolver.packs;
    await trust(engine, fixture.publicKey);

    await expect(settle(engine, await packs.refresh())).resolves.toMatchObject({
      state: 'awaiting-consent',
      hosts: ['publisher.example'],
    });
    expect(fixture.requested).toEqual([]);

    await expect(
      settle(engine, await packs.refresh({ allowExternal: true })),
    ).resolves.toMatchObject({ state: 'done' });
    // Checking the same manifest again is not a replay.
    await expect(
      settle(engine, await packs.refresh({ allowExternal: true })),
    ).resolves.toMatchObject({ state: 'done' });
    expect(fixture.requested).toEqual([MANIFEST_URL, MANIFEST_URL]);

    const preview = await packs.previewConsent('fixture-publisher/fixture-pack');
    expect(preview).toMatchObject({ version: '1.0.0', hosts: ['publisher.example'] });
    const consent = {
      confirmed: true as const,
      version: preview.version,
      licenseName: preview.license.name,
      licenseUrl: preview.license.url,
      licenseHash: preview.license.hash,
      downloadBytes: preview.downloadBytes,
      installedBytes: preview.installedBytes,
    };
    await expect(
      settle(engine, await packs.install(preview.id, { ...consent, licenseHash: '0'.repeat(64) })),
    ).resolves.toMatchObject({ state: 'error' });
    expect(fixture.requested).not.toContain(`${ORIGIN}/PACKED-MIB.mib`);
    expect(await engine.mibs.node('packedNode')).toBeNull();

    await expect(settle(engine, await packs.install(preview.id, consent))).resolves.toMatchObject({
      state: 'done',
    });
    expect(await engine.mibs.node('packedNode')).not.toBeNull();
    await expect(packs.list()).resolves.toMatchObject([
      { installedVersion: '1.0.0', state: 'installed' },
    ]);

    await expect(settle(engine, await packs.remove(preview.id))).resolves.toMatchObject({
      state: 'done',
    });
    expect(await engine.mibs.node('packedNode')).toBeNull();
    await engine.system.shutdown();
  }, 30_000);

  it('does not let an unannounced new key take over a known publisher', async () => {
    const first = await publisher();
    const second = await publisher('1.1.0', 'fixture-2027');
    let current = first.fetch;
    const engine = engineWith((request) => current(request));
    const packs = engine.resolver.packs;
    await trust(engine, first.publicKey);
    await settle(engine, await packs.refresh({ allowExternal: true }));

    current = second.fetch;
    await packs.addPublisher({
      publisher: 'fixture-publisher',
      keyId: 'fixture-2027',
      manifestUrl: MANIFEST_URL,
      publicKey: second.publicKey,
      keyFingerprint: await packs.fingerprint(second.publicKey),
    });
    await packs.revokePublisher('fixture-publisher', 'fixture-2026');
    await expect(
      settle(engine, await packs.refresh({ allowExternal: true })),
    ).resolves.toMatchObject({
      state: 'error',
      diagnostic: expect.stringContaining('key rotation requires an overlap manifest'),
    });
    await expect(packs.list()).resolves.toEqual([]);
    await engine.system.shutdown();
  });

  it('refuses a manifest signed with another key', async () => {
    const trusted = await publisher();
    const impostor = await publisher();
    const engine = engineWith(impostor.fetch);
    await trust(engine, trusted.publicKey);
    await expect(
      settle(engine, await engine.resolver.packs.refresh({ allowExternal: true })),
    ).resolves.toMatchObject({ state: 'error' });
    await expect(engine.resolver.packs.list()).resolves.toEqual([]);
    await engine.system.shutdown();
  });
});
