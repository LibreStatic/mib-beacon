import { describe, expect, it } from 'vitest';
import { nodeStorageFactory } from '@mibbeacon/transport/node';
import { runMigrations } from './migrate';
import { MibPackStore, MibPackStoreError, type MibPackConsent } from './mib-pack-store';

const baseManifest = {
  schemaVersion: 1 as const,
  publisher: 'fixture-publisher',
  keyId: 'fixture-2026',
  generatedAt: '2026-08-30T00:00:00Z',
  expiresAt: '2026-09-30T00:00:00Z',
  packs: [
    {
      id: 'fixture-pack',
      version: '2.0.0',
      displayName: 'Fixture MIBs',
      license: {
        name: 'Fixture license',
        url: 'https://publisher.example/license',
        redistributable: false,
      },
      downloadBytes: 12,
      installedBytes: 12,
      files: [
        {
          module: 'FIXTURE-MIB',
          url: 'https://publisher.example/mibs/FIXTURE-MIB.mib',
          sha256: 'a'.repeat(64),
          bytes: 12,
        },
      ],
    },
  ],
};

function createStore() {
  const db = nodeStorageFactory.open(':memory:');
  runMigrations(db);
  let clock = 10_000;
  return {
    db,
    nextTime: () => (clock += 1),
    store: new MibPackStore(db, () => clock),
  };
}

function consent(overrides: Partial<MibPackConsent> = {}): MibPackConsent {
  return {
    publisher: 'fixture-publisher',
    packId: 'fixture-pack',
    version: '2.0.0',
    licenseName: 'Fixture license',
    licenseUrl: 'https://publisher.example/license',
    licenseHash: 'license-hash',
    consentedAt: 10_001,
    consentVersion: 1,
    ...overrides,
  };
}

describe('MibPackStore', () => {
  it('persists trusted publisher lineage and rejects unapproved key rotation', () => {
    const { store, db } = createStore();
    store.registerPublisher({
      publisher: 'fixture-publisher',
      keyId: 'fixture-2026',
      keyFingerprint: 'sha256:old',
      lineageId: 'fixture-lineage',
      now: 10_001,
    });

    expect(() =>
      store.registerPublisher({
        publisher: 'fixture-publisher',
        keyId: 'fixture-2027',
        keyFingerprint: 'sha256:new',
        lineageId: 'fixture-lineage',
      }),
    ).toThrowError(MibPackStoreError);

    const rotated = store.registerPublisher({
      publisher: 'fixture-publisher',
      keyId: 'fixture-2027',
      keyFingerprint: 'sha256:new',
      lineageId: 'fixture-lineage',
      overlapWithFingerprint: 'sha256:old',
    });
    expect(rotated.keyId).toBe('fixture-2027');
    expect(store.listPublishers()).toHaveLength(2);
    db.close();
  });

  it('rejects replayed manifests while retaining the highest accepted generatedAt', () => {
    const { store, db } = createStore();
    store.registerPublisher({
      publisher: 'fixture-publisher',
      keyId: 'fixture-2026',
      keyFingerprint: 'sha256:key',
      lineageId: 'fixture-lineage',
    });
    const first = store.saveManifest({
      publisher: 'fixture-publisher',
      keyId: 'fixture-2026',
      keyFingerprint: 'sha256:key',
      lineageId: 'fixture-lineage',
      generatedAt: 20,
      expiresAt: 30,
      manifestHash: 'hash-1',
      manifestJson: JSON.stringify(baseManifest),
    });
    expect(store.latestManifest('fixture-publisher', 'fixture-lineage')?.id).toBe(first.id);
    // The identical signed manifest is a retry, not a replay.
    expect(
      store.saveManifest({
        publisher: 'fixture-publisher',
        keyId: 'fixture-2026',
        keyFingerprint: 'sha256:key',
        lineageId: 'fixture-lineage',
        generatedAt: 20,
        expiresAt: 30,
        manifestHash: 'hash-1',
        manifestJson: JSON.stringify(baseManifest),
      }).id,
    ).toBe(first.id);
    expect(() =>
      store.saveManifest({
        publisher: 'fixture-publisher',
        keyId: 'fixture-2026',
        keyFingerprint: 'sha256:key',
        lineageId: 'fixture-lineage',
        generatedAt: 20,
        expiresAt: 30,
        manifestHash: 'hash-2',
        manifestJson: JSON.stringify(baseManifest),
      }),
    ).toThrowError(MibPackStoreError);
    db.close();
  });

  it('requires exact version/license consent and supports atomic install, downgrade, remove, and restart', () => {
    const { store, db } = createStore();
    store.registerPublisher({
      publisher: 'fixture-publisher',
      keyId: 'fixture-2026',
      keyFingerprint: 'sha256:key',
      lineageId: 'fixture-lineage',
    });
    const snapshot = store.saveManifest({
      publisher: 'fixture-publisher',
      keyId: 'fixture-2026',
      keyFingerprint: 'sha256:key',
      lineageId: 'fixture-lineage',
      generatedAt: 20,
      expiresAt: 30,
      manifestHash: 'hash-1',
      manifestJson: JSON.stringify(baseManifest),
    });
    expect(() =>
      store.install({
        publisher: 'fixture-publisher',
        packId: 'fixture-pack',
        version: '2.0.0',
        manifestSnapshotId: snapshot.id,
        files: [],
      }),
    ).toThrowError(MibPackStoreError);
    store.saveConsent(consent());
    const installed = store.install({
      publisher: 'fixture-publisher',
      packId: 'fixture-pack',
      version: '2.0.0',
      manifestSnapshotId: snapshot.id,
      files: [{ module: 'FIXTURE-MIB', sha256: 'a'.repeat(64), contentKey: '12-hash', bytes: 12 }],
      now: 10_002,
    });
    expect(installed.files[0]?.contentKey).toBe('12-hash');

    const downgradeManifest = {
      ...baseManifest,
      generatedAt: '2026-08-30T01:00:00Z',
      packs: [{ ...baseManifest.packs[0], version: '1.0.0' }],
    };
    const downgradeSnapshot = store.saveManifest({
      publisher: 'fixture-publisher',
      keyId: 'fixture-2026',
      keyFingerprint: 'sha256:key',
      lineageId: 'fixture-lineage',
      generatedAt: 40,
      expiresAt: 50,
      manifestHash: 'hash-2',
      manifestJson: JSON.stringify(downgradeManifest),
    });
    store.saveConsent(consent({ version: '1.0.0' }));
    expect(() =>
      store.install({
        publisher: 'fixture-publisher',
        packId: 'fixture-pack',
        version: '1.0.0',
        manifestSnapshotId: downgradeSnapshot.id,
        files: [],
      }),
    ).toThrowError(MibPackStoreError);
    expect(
      store.install({
        publisher: 'fixture-publisher',
        packId: 'fixture-pack',
        version: '1.0.0',
        manifestSnapshotId: downgradeSnapshot.id,
        files: [],
        downgradeConfirmation: {
          currentVersion: '2.0.0',
          targetVersion: '1.0.0',
          confirmedAt: 10_002,
        },
      }).version,
    ).toBe('1.0.0');
    store.remove('fixture-publisher', 'fixture-pack', 10_003);
    expect(store.getInstalled('fixture-publisher', 'fixture-pack')?.state).toBe('removed');
    const restarted = new MibPackStore(db, () => 10_004);
    expect(restarted.getInstalled('fixture-publisher', 'fixture-pack')?.state).toBe('removed');
    db.close();
  });
});
