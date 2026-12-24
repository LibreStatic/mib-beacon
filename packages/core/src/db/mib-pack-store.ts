import type { MibPack, PackManifest } from '@mibbeacon/resolver';
import type { StorageAdapter } from '@mibbeacon/transport';

export type MibPackInstallState = 'installed' | 'removed' | 'uncertain';

export interface MibPackPublisher {
  publisher: string;
  keyId: string;
  keyFingerprint: string;
  lineageId: string;
  trusted: boolean;
  firstSeenAt: number;
  lastSeenAt: number;
}

export interface MibPackManifestSnapshot {
  id: string;
  publisher: string;
  keyId: string;
  keyFingerprint: string;
  lineageId: string;
  generatedAt: number;
  expiresAt: number;
  manifestHash: string;
  manifestJson: string;
  capturedAt: number;
}

export interface MibPackConsent {
  publisher: string;
  packId: string;
  version: string;
  licenseName: string;
  licenseUrl: string;
  licenseHash: string;
  consentedAt: number;
  consentVersion: number;
}

export interface MibPackFileRecord {
  module: string;
  sha256: string;
  contentKey: string;
  bytes: number;
}

export interface MibPackInstalled {
  publisher: string;
  packId: string;
  version: string;
  state: MibPackInstallState;
  updateAvailableVersion?: string;
  updatedAt: number;
  files: MibPackFileRecord[];
}

export interface RegisterPublisherInput {
  publisher: string;
  keyId: string;
  keyFingerprint: string;
  lineageId: string;
  trusted?: boolean;
  overlapWithFingerprint?: string;
  now?: number;
}

export interface SaveManifestInput {
  id?: string;
  publisher: string;
  keyId: string;
  keyFingerprint: string;
  lineageId: string;
  generatedAt: number;
  expiresAt: number;
  manifestHash: string;
  manifestJson: string;
  now?: number;
}

export interface InstallPackInput {
  publisher: string;
  packId: string;
  version: string;
  manifestSnapshotId: string;
  files: readonly MibPackFileRecord[];
  now?: number;
  downgradeConfirmation?: {
    currentVersion: string;
    targetVersion: string;
    confirmedAt: number;
  };
}

export class MibPackStoreError extends Error {
  constructor(
    readonly code:
      | 'PUBLISHER_NOT_TRUSTED'
      | 'KEY_ROTATION_REQUIRES_OVERLAP'
      | 'KEY_SUPERSEDED'
      | 'MANIFEST_REPLAY'
      | 'CONSENT_REQUIRED'
      | 'DOWNGRADE_REQUIRES_CONFIRMATION'
      | 'INVALID_DOWNGRADE_CONFIRMATION'
      | 'SNAPSHOT_NOT_FOUND'
      | 'PACK_NOT_FOUND',
    message: string,
  ) {
    super(message);
    this.name = 'MibPackStoreError';
  }
}

interface PublisherRow {
  publisher: string;
  key_id: string;
  key_fingerprint: string;
  lineage_id: string;
  trusted: number;
  first_seen_at: number;
  last_seen_at: number;
}

interface ManifestRow {
  id: string;
  publisher: string;
  key_id: string;
  key_fingerprint: string;
  lineage_id: string;
  generated_at: number;
  expires_at: number;
  manifest_hash: string;
  manifest_json: string;
  captured_at: number;
}

interface ConsentRow {
  publisher: string;
  pack_id: string;
  version: string;
  license_name: string;
  license_url: string;
  license_hash: string;
  consented_at: number;
  consent_version: number;
}

interface InstalledRow {
  publisher: string;
  pack_id: string;
  version: string;
  state: MibPackInstallState;
  update_available_version: string | null;
  updated_at: number;
}

interface FileRow {
  module: string;
  sha256: string;
  content_key: string;
  bytes: number;
}

export class MibPackStore {
  private sequence = 0;

  constructor(
    private readonly db: StorageAdapter,
    private readonly now: () => number = Date.now,
    private readonly makeId: (prefix: string) => string = (prefix) => {
      this.sequence += 1;
      return `${prefix}-${this.now().toString(36)}-${this.sequence.toString(36)}`;
    },
  ) {}

  listPublishers(): MibPackPublisher[] {
    return this.db
      .all<PublisherRow>('SELECT * FROM mib_pack_publishers ORDER BY publisher, key_id')
      .map(publisherFromRow);
  }

  registerPublisher(input: RegisterPublisherInput): MibPackPublisher {
    const existing = this.db.get<PublisherRow>(
      'SELECT * FROM mib_pack_publishers WHERE publisher = ? AND key_fingerprint = ?',
      [input.publisher, input.keyFingerprint],
    );
    const sibling = this.db.get<PublisherRow>(
      `SELECT * FROM mib_pack_publishers
       WHERE publisher = ? AND lineage_id = ? AND key_fingerprint <> ? AND trusted = 1
       ORDER BY last_seen_at DESC LIMIT 1`,
      [input.publisher, input.lineageId, input.keyFingerprint],
    );
    if (!existing && sibling && input.overlapWithFingerprint !== sibling.key_fingerprint) {
      throw new MibPackStoreError(
        'KEY_ROTATION_REQUIRES_OVERLAP',
        `Publisher ${input.publisher} key rotation requires an overlap manifest signed by ${sibling.key_fingerprint}.`,
      );
    }
    if (existing && !existing.trusted && input.trusted !== false) {
      throw new MibPackStoreError(
        'KEY_SUPERSEDED',
        `Publisher ${input.publisher} key ${input.keyFingerprint} was replaced by a newer key.`,
      );
    }
    // The replaced key may no longer publish for this lineage.
    if (!existing && sibling) {
      this.db.run(
        'UPDATE mib_pack_publishers SET trusted = 0 WHERE publisher = ? AND lineage_id = ?',
        [input.publisher, input.lineageId],
      );
    }
    const timestamp = input.now ?? this.now();
    this.db.run(
      `INSERT INTO mib_pack_publishers
       (publisher, key_id, key_fingerprint, lineage_id, trusted, first_seen_at, last_seen_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(publisher, key_fingerprint) DO UPDATE SET
         key_id = excluded.key_id, lineage_id = excluded.lineage_id,
         trusted = excluded.trusted, last_seen_at = excluded.last_seen_at`,
      [
        input.publisher,
        input.keyId,
        input.keyFingerprint,
        input.lineageId,
        input.trusted === false ? 0 : 1,
        existing?.first_seen_at ?? timestamp,
        timestamp,
      ],
    );
    return publisherFromRow(
      this.db.get<PublisherRow>(
        'SELECT * FROM mib_pack_publishers WHERE publisher = ? AND key_fingerprint = ?',
        [input.publisher, input.keyFingerprint],
      )!,
    );
  }

  saveManifest(input: SaveManifestInput): MibPackManifestSnapshot {
    const publisher = this.db.get<PublisherRow>(
      'SELECT * FROM mib_pack_publishers WHERE publisher = ? AND key_fingerprint = ?',
      [input.publisher, input.keyFingerprint],
    );
    if (!publisher || !publisher.trusted) {
      throw new MibPackStoreError(
        'PUBLISHER_NOT_TRUSTED',
        `Publisher ${input.publisher} key ${input.keyFingerprint} is not trusted.`,
      );
    }
    const latest = this.db.get<{ generated_at: number }>(
      `SELECT generated_at FROM mib_pack_manifest_snapshots
       WHERE publisher = ? AND lineage_id = ? ORDER BY generated_at DESC LIMIT 1`,
      [input.publisher, input.lineageId],
    );
    // The same signed manifest may be presented again (a retry, or a second pack
    // from it); only older or different content at that time is a replay.
    const current = this.latestManifest(input.publisher, input.lineageId);
    if (
      current &&
      current.generatedAt === input.generatedAt &&
      current.manifestHash === input.manifestHash
    )
      return current;
    if (latest && input.generatedAt <= latest.generated_at) {
      throw new MibPackStoreError(
        'MANIFEST_REPLAY',
        `Manifest generated at ${input.generatedAt} is not newer than ${latest.generated_at}.`,
      );
    }
    const snapshot: MibPackManifestSnapshot = {
      id: input.id ?? this.makeId('manifest'),
      publisher: input.publisher,
      keyId: input.keyId,
      keyFingerprint: input.keyFingerprint,
      lineageId: input.lineageId,
      generatedAt: input.generatedAt,
      expiresAt: input.expiresAt,
      manifestHash: input.manifestHash,
      manifestJson: input.manifestJson,
      capturedAt: input.now ?? this.now(),
    };
    this.db.run(
      `INSERT INTO mib_pack_manifest_snapshots
       (id, publisher, key_id, key_fingerprint, lineage_id, generated_at, expires_at,
        manifest_hash, manifest_json, captured_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        snapshot.id,
        snapshot.publisher,
        snapshot.keyId,
        snapshot.keyFingerprint,
        snapshot.lineageId,
        snapshot.generatedAt,
        snapshot.expiresAt,
        snapshot.manifestHash,
        snapshot.manifestJson,
        snapshot.capturedAt,
      ],
    );
    return snapshot;
  }

  latestManifest(publisher: string, lineageId: string): MibPackManifestSnapshot | null {
    const row = this.db.get<ManifestRow>(
      `SELECT * FROM mib_pack_manifest_snapshots
       WHERE publisher = ? AND lineage_id = ? ORDER BY generated_at DESC LIMIT 1`,
      [publisher, lineageId],
    );
    return row ? manifestFromRow(row) : null;
  }

  saveConsent(consent: MibPackConsent): MibPackConsent {
    this.db.run(
      `INSERT INTO mib_pack_consents
       (publisher, pack_id, version, license_name, license_url, license_hash, consented_at, consent_version)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(publisher, pack_id) DO UPDATE SET
         version = excluded.version, license_name = excluded.license_name,
         license_url = excluded.license_url, license_hash = excluded.license_hash,
         consented_at = excluded.consented_at, consent_version = excluded.consent_version`,
      [
        consent.publisher,
        consent.packId,
        consent.version,
        consent.licenseName,
        consent.licenseUrl,
        consent.licenseHash,
        consent.consentedAt,
        consent.consentVersion,
      ],
    );
    return consent;
  }

  getConsent(publisher: string, packId: string): MibPackConsent | null {
    const row = this.db.get<ConsentRow>(
      'SELECT * FROM mib_pack_consents WHERE publisher = ? AND pack_id = ?',
      [publisher, packId],
    );
    return row ? consentFromRow(row) : null;
  }

  install(input: InstallPackInput): MibPackInstalled {
    const snapshot = this.db.get<ManifestRow>(
      'SELECT * FROM mib_pack_manifest_snapshots WHERE id = ?',
      [input.manifestSnapshotId],
    );
    if (!snapshot) throw new MibPackStoreError('SNAPSHOT_NOT_FOUND', input.manifestSnapshotId);
    const manifest = JSON.parse(snapshot.manifest_json) as PackManifest;
    const pack = manifest.packs.find((candidate: MibPack) => candidate.id === input.packId);
    const consent = this.getConsent(input.publisher, input.packId);
    if (
      !pack ||
      pack.version !== input.version ||
      !consent ||
      consent.version !== input.version ||
      consent.licenseName !== pack.license.name ||
      consent.licenseUrl !== pack.license.url
    ) {
      throw new MibPackStoreError(
        'CONSENT_REQUIRED',
        `Exact license and size consent is required for ${input.publisher}/${input.packId}@${input.version}.`,
      );
    }
    const current = this.db.get<InstalledRow>(
      'SELECT * FROM mib_pack_installed WHERE publisher = ? AND pack_id = ?',
      [input.publisher, input.packId],
    );
    if (current && current.state === 'installed' && compareVersions(input.version, current.version) < 0) {
      const confirmation = input.downgradeConfirmation;
      if (!confirmation) {
        throw new MibPackStoreError(
          'DOWNGRADE_REQUIRES_CONFIRMATION',
          `Downgrading ${input.packId} from ${current.version} to ${input.version} requires confirmation.`,
        );
      }
      if (
        confirmation.currentVersion !== current.version ||
        confirmation.targetVersion !== input.version
      ) {
        throw new MibPackStoreError('INVALID_DOWNGRADE_CONFIRMATION', 'Downgrade confirmation is stale.');
      }
    }
    const now = input.now ?? this.now();
    this.db.transaction(() => {
      this.db.run(
        `INSERT INTO mib_pack_versions
         (publisher, pack_id, version, manifest_snapshot_id, installed_at, removed_at)
         VALUES (?, ?, ?, ?, ?, NULL)
         ON CONFLICT(publisher, pack_id, version) DO UPDATE SET
           manifest_snapshot_id = excluded.manifest_snapshot_id,
           installed_at = excluded.installed_at, removed_at = NULL`,
        [input.publisher, input.packId, input.version, input.manifestSnapshotId, now],
      );
      this.db.run(
        'DELETE FROM mib_pack_files WHERE publisher = ? AND pack_id = ? AND version = ?',
        [input.publisher, input.packId, input.version],
      );
      for (const file of input.files) {
        this.db.run(
          `INSERT INTO mib_pack_files
           (publisher, pack_id, version, module, sha256, content_key, bytes)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            input.publisher,
            input.packId,
            input.version,
            file.module,
            file.sha256,
            file.contentKey,
            file.bytes,
          ],
        );
      }
      this.db.run(
        `INSERT INTO mib_pack_installed
         (publisher, pack_id, version, state, update_available_version, updated_at)
         VALUES (?, ?, ?, 'installed', NULL, ?)
         ON CONFLICT(publisher, pack_id) DO UPDATE SET
           version = excluded.version, state = 'installed',
           update_available_version = NULL, updated_at = excluded.updated_at`,
        [input.publisher, input.packId, input.version, now],
      );
    });
    return this.getInstalled(input.publisher, input.packId)!;
  }

  markUpdateAvailable(publisher: string, packId: string, version: string, now = this.now()): void {
    this.db.run(
      `UPDATE mib_pack_installed SET update_available_version = ?, updated_at = ?
       WHERE publisher = ? AND pack_id = ?`,
      [version, now, publisher, packId],
    );
  }

  getInstalled(publisher: string, packId: string): MibPackInstalled | null {
    const row = this.db.get<InstalledRow>(
      'SELECT * FROM mib_pack_installed WHERE publisher = ? AND pack_id = ?',
      [publisher, packId],
    );
    if (!row) return null;
    return { ...installedFromRow(row), files: this.files(publisher, packId, row.version) };
  }

  listInstalled(): MibPackInstalled[] {
    return this.db
      .all<InstalledRow>('SELECT * FROM mib_pack_installed ORDER BY publisher, pack_id')
      .map((row) => ({ ...installedFromRow(row), files: this.files(row.publisher, row.pack_id, row.version) }));
  }

  remove(publisher: string, packId: string, now = this.now()): MibPackInstalled {
    const current = this.getInstalled(publisher, packId);
    if (!current) throw new MibPackStoreError('PACK_NOT_FOUND', `${publisher}/${packId}`);
    this.db.run(
      `UPDATE mib_pack_installed SET state = 'removed', updated_at = ?
       WHERE publisher = ? AND pack_id = ?`,
      [now, publisher, packId],
    );
    this.db.run(
      `UPDATE mib_pack_versions SET removed_at = ?
       WHERE publisher = ? AND pack_id = ? AND version = ?`,
      [now, publisher, packId, current.version],
    );
    return this.getInstalled(publisher, packId)!;
  }

  markUncertain(publisher: string, packId: string, now = this.now()): void {
    this.db.run(
      `UPDATE mib_pack_installed SET state = 'uncertain', updated_at = ?
       WHERE publisher = ? AND pack_id = ?`,
      [now, publisher, packId],
    );
  }

  private files(publisher: string, packId: string, version: string): MibPackFileRecord[] {
    return this.db
      .all<FileRow>(
        `SELECT module, sha256, content_key, bytes FROM mib_pack_files
         WHERE publisher = ? AND pack_id = ? AND version = ? ORDER BY module`,
        [publisher, packId, version],
      )
      .map((row) => ({ ...row, contentKey: row.content_key }));
  }
}

function publisherFromRow(row: PublisherRow): MibPackPublisher {
  return { ...row, keyId: row.key_id, keyFingerprint: row.key_fingerprint, lineageId: row.lineage_id, trusted: row.trusted === 1, firstSeenAt: row.first_seen_at, lastSeenAt: row.last_seen_at };
}

function manifestFromRow(row: ManifestRow): MibPackManifestSnapshot {
  return { ...row, keyId: row.key_id, keyFingerprint: row.key_fingerprint, lineageId: row.lineage_id, generatedAt: row.generated_at, expiresAt: row.expires_at, manifestHash: row.manifest_hash, manifestJson: row.manifest_json, capturedAt: row.captured_at };
}

function consentFromRow(row: ConsentRow): MibPackConsent {
  return { ...row, packId: row.pack_id, licenseName: row.license_name, licenseUrl: row.license_url, licenseHash: row.license_hash, consentedAt: row.consented_at, consentVersion: row.consent_version };
}

function installedFromRow(row: InstalledRow): Omit<MibPackInstalled, 'files'> {
  return { ...row, packId: row.pack_id, updateAvailableVersion: row.update_available_version ?? undefined, updatedAt: row.updated_at };
}

function compareVersions(left: string, right: string): number {
  const a = left.split(/[.+-]/u).map((part) => (/^\d+$/u.test(part) ? Number(part) : part));
  const b = right.split(/[.+-]/u).map((part) => (/^\d+$/u.test(part) ? Number(part) : part));
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    const l = a[index] ?? 0;
    const r = b[index] ?? 0;
    if (l === r) continue;
    if (typeof l === 'number' && typeof r === 'number') return l < r ? -1 : 1;
    return String(l).localeCompare(String(r));
  }
  return 0;
}
