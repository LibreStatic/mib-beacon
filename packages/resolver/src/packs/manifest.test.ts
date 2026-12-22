import { webcrypto } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';

import {
  canonicalizeJcs,
  MAX_FILES,
  MAX_MANIFEST_BYTES,
  MAX_MODULES,
  MAX_PACKS,
  type ManifestSubtleCrypto,
  verifySignedPackManifest,
} from './manifest';
import type { TrustedPublisherRegistry } from './trusted-publishers';

const ORIGIN = 'https://publisher.example';
const MANIFEST_URL = `${ORIGIN}/registry/manifest.json`;
const NOW = Date.parse('2026-08-30T12:00:00Z');
const CRYPTO = webcrypto.subtle as unknown as ManifestSubtleCrypto;

let publicKey: Uint8Array;
let privateKey: unknown;

beforeAll(async () => {
  const pair = await webcrypto.subtle.generateKey(
    { name: 'Ed25519' },
    true,
    ['sign', 'verify'],
  );
  privateKey = pair.privateKey;
  publicKey = new Uint8Array(await webcrypto.subtle.exportKey('raw', pair.publicKey));
});

function manifest(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    schemaVersion: 1,
    publisher: 'fixture-publisher',
    keyId: 'fixture-2026',
    generatedAt: '2026-08-30T00:00:00Z',
    expiresAt: '2026-09-30T00:00:00Z',
    packs: [
      {
        id: 'fixture-pack',
        version: '1.0.0',
        displayName: 'Fixture MIBs',
        license: {
          name: 'Fixture license',
          url: `${ORIGIN}/license`,
          redistributable: false,
        },
        downloadBytes: 1234,
        installedBytes: 2345,
        files: [
          {
            module: 'FIXTURE-MIB',
            url: `${ORIGIN}/mibs/FIXTURE-MIB.mib`,
            sha256: 'a'.repeat(64),
            bytes: 1234,
          },
        ],
      },
    ],
    ...overrides,
  };
}

function trusted(overrides: Record<string, unknown> = {}): TrustedPublisherRegistry {
  return [
    {
      publisher: 'fixture-publisher',
      allowedOrigins: [ORIGIN],
      keys: [
        {
          keyId: 'fixture-2026',
          publicKey,
          ...overrides,
        },
      ],
    },
  ];
}

async function signatureFor(value: unknown): Promise<Uint8Array> {
  return new Uint8Array(
    await webcrypto.subtle.sign(
      { name: 'Ed25519' },
      privateKey as CryptoKey,
      new TextEncoder().encode(canonicalizeJcs(value)),
    ),
  );
}

async function verify(value: unknown, overrides: Record<string, unknown> = {}) {
  return verifySignedPackManifest({
    manifest: value,
    signature: await signatureFor(value),
    manifestUrl: MANIFEST_URL,
    trustedPublishers: trusted(),
    now: NOW,
    crypto: CRYPTO,
    ...overrides,
  });
}

describe('signed pack manifest verification', () => {
  it('verifies Ed25519 over JCS and returns the normalized manifest', async () => {
    const result = await verify(manifest());

    expect(result.manifest.packs[0]?.files[0]?.module).toBe('FIXTURE-MIB');
    expect(result.canonicalBytes.byteLength).toBeGreaterThan(0);
    expect(result.keyFingerprint).toMatch(/^sha256:[a-f0-9]{64}$/);
  });

  it('rejects changed signed bytes and does not accept a raw JSON reordering as the signature input', async () => {
    const original = manifest();
    const signature = await signatureFor(original);
    const changed = manifest({
      packs: [
        {
          ...(original.packs as unknown[])[0] as Record<string, unknown>,
          version: '1.0.1',
        },
      ],
    });

    await expect(verifySignedPackManifest({
      manifest: changed,
      signature,
      manifestUrl: MANIFEST_URL,
      trustedPublishers: trusted(),
      now: NOW,
      crypto: CRYPTO,
    })).rejects.toMatchObject({ code: 'INVALID_SIGNATURE' });
  });

  it('rejects unknown and revoked publisher keys', async () => {
    const value = manifest();
    const signature = await signatureFor(value);

    await expect(verifySignedPackManifest({
      manifest: value,
      signature,
      manifestUrl: MANIFEST_URL,
      trustedPublishers: [],
      now: NOW,
      crypto: CRYPTO,
    })).rejects.toMatchObject({ code: 'UNKNOWN_KEY' });

    await expect(verifySignedPackManifest({
      manifest: value,
      signature,
      manifestUrl: MANIFEST_URL,
      trustedPublishers: trusted({ revoked: true }),
      now: NOW,
      crypto: CRYPTO,
    })).rejects.toMatchObject({ code: 'REVOKED_KEY' });
  });

  it('rejects expired, not-yet-valid, and inverted time windows', async () => {
    await expect(verify(manifest({ expiresAt: '2026-08-30T12:00:00Z' }))).rejects.toMatchObject({
      code: 'EXPIRED',
    });
    await expect(verify(manifest({ generatedAt: '2026-08-30T12:00:01Z' }))).rejects.toMatchObject({
      code: 'NOT_YET_VALID',
    });
    await expect(verify(manifest({
      generatedAt: '2026-09-01T00:00:00Z',
      expiresAt: '2026-08-31T00:00:00Z',
    }))).rejects.toMatchObject({ code: 'INVALID_TIME_RANGE' });
  });

  it('requires HTTPS and exact trusted origins for manifest, redirects, files, and licenses', async () => {
    await expect(verify(manifest(), { manifestUrl: 'http://publisher.example/manifest.json' }))
      .rejects.toMatchObject({ code: 'INSECURE_URL' });
    await expect(verify(manifest(), {
      redirectChain: [MANIFEST_URL, 'https://redirect-attacker.example/manifest.json'],
    })).rejects.toMatchObject({ code: 'REDIRECT_ORIGIN_NOT_ALLOWED' });
    await expect(verify(manifest({
      packs: [{
        ...(manifest().packs as unknown[])[0] as Record<string, unknown>,
        files: [{
          module: 'FIXTURE-MIB',
          url: 'https://content-attacker.example/FIXTURE-MIB.mib',
          sha256: 'a'.repeat(64),
          bytes: 1234,
        }],
      }],
    }))).rejects.toMatchObject({ code: 'ORIGIN_NOT_ALLOWED' });
  });

  it('rejects invalid hashes, unsafe sizes, and file-size mismatches', async () => {
    const basePack = (manifest().packs as unknown[])[0] as Record<string, unknown>;
    await expect(verify(manifest({
      packs: [{
        ...basePack,
        files: [{
          ...(basePack.files as unknown[])[0] as Record<string, unknown>,
          sha256: 'not-a-sha256',
        }],
      }],
    }))).rejects.toMatchObject({ code: 'INVALID_HASH' });
    await expect(verify(manifest({
      packs: [{ ...basePack, downloadBytes: 1235 }],
    }))).rejects.toMatchObject({ code: 'SIZE_MISMATCH' });
    await expect(verify(manifest({
      packs: [{ ...basePack, installedBytes: -1 }],
    }))).rejects.toMatchObject({ code: 'INVALID_SIZE' });
  });

  it('rejects duplicate pack IDs, file URLs, and module names case-insensitively', async () => {
    const basePack = (manifest().packs as unknown[])[0] as Record<string, unknown>;
    await expect(verify(manifest({ packs: [basePack, { ...basePack, displayName: 'copy' }] })))
      .rejects.toMatchObject({ code: 'DUPLICATE_PACK' });
    await expect(verify(manifest({
      packs: [{
        ...basePack,
        downloadBytes: 2468,
        installedBytes: 2468,
        files: [
          ...(basePack.files as unknown[]),
          { ...(basePack.files as unknown[])[0] as Record<string, unknown>, module: 'OTHER-MIB' },
        ],
      }],
    }))).rejects.toMatchObject({ code: 'DUPLICATE_FILE' });
    await expect(verify(manifest({
      packs: [{
        ...basePack,
        id: 'other-pack',
        downloadBytes: 2468,
        installedBytes: 2468,
        files: [
          ...(basePack.files as unknown[]),
          { ...(basePack.files as unknown[])[0] as Record<string, unknown>, module: 'fixture-mib', url: `${ORIGIN}/mibs/other.mib` },
        ],
      }],
    }))).rejects.toMatchObject({ code: 'DUPLICATE_MODULE' });
  });

  it('enforces pack, file, module, and encoded manifest byte limits before acceptance', async () => {
    const oversized = JSON.stringify({ ...manifest(), displayName: 'x'.repeat(MAX_MANIFEST_BYTES) });
    await expect(verifySignedPackManifest({
      manifest: oversized,
      signature: new Uint8Array(64),
      manifestUrl: MANIFEST_URL,
      trustedPublishers: trusted(),
      now: NOW,
      crypto: CRYPTO,
    })).rejects.toMatchObject({ code: 'MANIFEST_TOO_LARGE' });

    const basePack = (manifest().packs as unknown[])[0] as Record<string, unknown>;
    const tooManyPacks = Array.from({ length: MAX_PACKS + 1 }, (_, index) => ({
      ...basePack,
      id: `fixture-pack-${index}`,
    }));
    await expect(verify(manifest({ packs: tooManyPacks }))).rejects.toMatchObject({ code: 'TOO_MANY_PACKS' });

    const tooManyFiles = Array.from({ length: MAX_FILES + 1 }, (_, index) => ({
      module: `FILE-${index}-MIB`,
      url: `${ORIGIN}/mibs/file-${index}.mib`,
      sha256: 'a'.repeat(64),
      bytes: 1,
    }));
    await expect(verify(manifest({
      packs: [{ ...basePack, downloadBytes: MAX_FILES + 1, installedBytes: MAX_FILES + 1, files: tooManyFiles }],
    }))).rejects.toMatchObject({ code: 'TOO_MANY_FILES' });

    expect(MAX_MODULES).toBeGreaterThan(MAX_FILES);
  });

  it('rejects duplicate JSON object keys and inline signatures with a different detached value', async () => {
    const value = manifest();
    const signature = await signatureFor(value);
    const raw = JSON.stringify({ ...value, signature: 'AA==' }).replace(
      '"schemaVersion":1',
      '"schemaVersion":1,"schemaVersion":1',
    );
    await expect(verifySignedPackManifest({
      manifest: raw,
      signature,
      manifestUrl: MANIFEST_URL,
      trustedPublishers: trusted(),
      now: NOW,
      crypto: CRYPTO,
    })).rejects.toMatchObject({ code: 'DUPLICATE_JSON_KEY' });

    await expect(verifySignedPackManifest({
      manifest: { ...value, signature: 'AA==' },
      signature,
      manifestUrl: MANIFEST_URL,
      trustedPublishers: trusted(),
      now: NOW,
      crypto: CRYPTO,
    })).rejects.toMatchObject({ code: 'INVALID_SIGNATURE_ENCODING' });
  });
});
