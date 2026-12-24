import { createHash, webcrypto } from 'node:crypto';
import { tmpdir } from 'node:os';
import { describe, expect, it } from 'vitest';
import { canonicalizeJcs, keyRotationStatement } from '@mibbeacon/resolver';
import type { HttpClient, Transport } from '@mibbeacon/transport';
import { createNodeTransport } from '@mibbeacon/transport/node';
import type { ResolverPackOperationHandle } from './api/engine-api';
import { sha256Utf8 } from './db/mib-workspace-store';
import { createEngine } from './engine';
import { verifyEd25519 } from '../../transport/src/react-native/ed25519';

type Engine = ReturnType<typeof createEngine>;

const ORIGIN = 'https://publisher.example';
const MANIFEST_URL = `${ORIGIN}/manifest.json`;
const MODULE = `PACKED-MIB DEFINITIONS ::= BEGIN
IMPORTS enterprises FROM SNMPv2-SMI;
packedNode OBJECT IDENTIFIER ::= { enterprises 99123 }
END`;
const bytes = new TextEncoder().encode(MODULE).byteLength;

/** Signs the handover to `next` the way a publisher holding the previous key would. */
async function rotation(
  previous: { pair: CryptoKeyPair; publicKey: string },
  keyId: string,
  nextPublicKey: Buffer,
) {
  const fingerprint = (key: Buffer) => `sha256:${createHash('sha256').update(key).digest('hex')}`;
  const signature = await webcrypto.subtle.sign(
    { name: 'Ed25519' },
    previous.pair.privateKey,
    keyRotationStatement({
      publisher: 'fixture-publisher',
      keyId,
      keyFingerprint: fingerprint(nextPublicKey),
      previousKeyFingerprint: fingerprint(Buffer.from(previous.publicKey, 'base64')),
    }),
  );
  return {
    previousPublicKey: previous.publicKey,
    signature: Buffer.from(signature).toString('base64'),
  };
}

async function publisher(
  version = '1.0.0',
  keyId = 'fixture-2026',
  rotateFrom?: { pair: CryptoKeyPair; publicKey: string },
) {
  const pair = (await webcrypto.subtle.generateKey({ name: 'Ed25519' }, true, [
    'sign',
    'verify',
  ])) as CryptoKeyPair;
  const publicKey = Buffer.from(await webcrypto.subtle.exportKey('raw', pair.publicKey));
  const manifest = {
    schemaVersion: 1,
    publisher: 'fixture-publisher',
    keyId,
    // A replacement is issued after what it replaces, or it counts as a replay.
    generatedAt: new Date(Date.now() - (rotateFrom ? 30_000 : 60_000)).toISOString(),
    expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
    ...(rotateFrom ? { keyRotation: await rotation(rotateFrom, keyId, publicKey) } : {}),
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
  return { pair, publicKey: publicKey.toString('base64'), requested, fetch };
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

  async function rotateTo(
    second: Awaited<ReturnType<typeof publisher>>,
    first: Awaited<ReturnType<typeof publisher>>,
  ) {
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
    const status = await settle(engine, await packs.refresh({ allowExternal: true }));
    return { engine, packs, status };
  }

  it('accepts a new key whose manifest the trusted key vouched for, and retires that key', async () => {
    const first = await publisher();
    const second = await publisher('1.1.0', 'fixture-2027', first);
    const { engine, packs, status } = await rotateTo(second, first);
    expect(status).toMatchObject({ state: 'done' });
    await expect(packs.list()).resolves.toMatchObject([{ version: '1.1.0' }]);
    await expect(packs.publishers()).resolves.toMatchObject([
      { keyId: 'fixture-2026', state: 'revoked', diagnostic: 'Superseded by key fixture-2027' },
      { keyId: 'fixture-2027', state: 'trusted' },
    ]);
    // The retired key is not checked again, and the handover stays in place.
    await expect(
      settle(engine, await packs.refresh({ allowExternal: true })),
    ).resolves.toMatchObject({ state: 'done' });
    await engine.system.shutdown();
  });

  it('refuses a rotation statement forged with a key that was never trusted', async () => {
    const first = await publisher();
    const attacker = await publisher();
    const second = await publisher('1.1.0', 'fixture-2027', attacker);
    const { engine, status } = await rotateTo(second, first);
    expect(status).toMatchObject({
      state: 'error',
      diagnostic: expect.stringContaining('requires an overlap manifest'),
    });
    await engine.system.shutdown();
  });

  it('refuses a rotation statement that only claims to be from the trusted key', async () => {
    const first = await publisher();
    const attacker = await publisher();
    const second = await publisher('1.1.0', 'fixture-2027', {
      pair: attacker.pair,
      publicKey: first.publicKey,
    });
    const { engine, status } = await rotateTo(second, first);
    expect(status).toMatchObject({
      state: 'error',
      diagnostic: expect.stringContaining('Key rotation statement is invalid'),
    });
    await engine.system.shutdown();
  });

  it('verifies signatures with the host CryptoProvider when it brings its own', async () => {
    const fixture = await publisher();
    const node = createNodeTransport({ host: 'cli-local', dataDir: tmpdir() });
    let calls = 0;
    const engine = createEngine(
      {
        ...node,
        crypto: {
          ...node.crypto,
          verifyEd25519: (publicKey, signature, data) => {
            calls += 1;
            return verifyEd25519(publicKey, signature, data);
          },
        },
        http: { fetch: fixture.fetch },
      },
      { dbPath: ':memory:' },
    );
    await trust(engine, fixture.publicKey);
    await expect(
      settle(engine, await engine.resolver.packs.refresh({ allowExternal: true })),
    ).resolves.toMatchObject({ state: 'done' });
    expect(calls).toBeGreaterThan(0);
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
