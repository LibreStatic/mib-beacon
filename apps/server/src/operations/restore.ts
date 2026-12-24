/**
 * Offline restore. The archive is verified completely before anything is written; data is
 * then built beside the live installation (new control database, new tenant volumes),
 * checked by starting a worker on every volume, and activated by the journaled switch.
 * A rehearsal runs the same steps and discards the result.
 */
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readFileSync } from 'node:fs';
import { mkdir, mkdtemp, open, readdir, rm, statfs, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import {
  CONTROL_PLANE_SCHEMA_VERSION,
  ControlPlaneStore,
  createTenantKeyEnvelope,
  decryptTenantKeyEnvelope,
} from '@mibbeacon/control-plane';

import { reencryptServerSecrets } from '../secrets';
import { createTenantKeyCodec } from '../workers/worker-process';
import {
  assertDatabaseIntegrity,
  snapshotDatabase,
  TENANT_ENGINE_SCHEMA_VERSION,
  type TenantFile,
} from '../workers/worker-checkpoint';
import {
  CONTROL_DB_ENTRY,
  CREDENTIALS_ENTRY,
  MASTER_KEY_ENTRY,
  readArchive,
  tenantEntryPrefix,
  tenantKeyEntry,
  throwIfAborted,
  type ArchiveTenant,
  type BackupManifest,
} from './archive';
import { asMaintenanceError } from './backup';
import { MaintenanceError } from './errors';
import {
  controlDatabasePath,
  CURRENT_STAMP,
  maintenanceDirectory,
  readControlSchema,
  syncDirectory,
  writeVolumeRevision,
} from './installation';
import {
  activate,
  readHistory,
  rekeyControlDatabase,
  resetWorkerStates,
  revokeRestoredSessions,
  sealDatabase,
  syncFile,
  tenantRevisions,
  recoverSwitch,
  type SwitchStep,
} from './switch';
import type { TenantDataHost, TenantDataSession } from './tenant-host';

const MAX_BUFFERED_FILE_BYTES = 64 * 1024 * 1024;
const WRITE_CHUNK_BYTES = 512 * 1024;

export type RestorePhase =
  'verified' | 'control-staged' | 'tenant-restored' | 'checked' | SwitchStep | 'switched';

export interface RestoreOptions {
  readonly dataDir: string;
  readonly archivePath: string;
  /** age identity (AGE-SECRET-KEY-1...). */
  readonly identity: string;
  /** The master key this installation is currently configured with, if any. */
  readonly configuredMasterKey?: Buffer | null;
  /** Full restore: re-wrap every secret from the archived key to this one. */
  readonly newMasterKey?: Buffer | null;
  /** Full restore: write the archived master key to this new mode-0600 file. */
  readonly installMasterKeyPath?: string | null;
  /** Workers for the staged control database; envelopes are opened with `masterKey`. */
  readonly hostFor: (
    store: ControlPlaneStore,
    masterKey: Buffer,
    databasePath: string,
  ) => TenantDataHost;
  readonly rehearse?: boolean;
  /** Single-tenant restore: slug of the new tenant. */
  readonly slug?: string;
  /** Only an in-place upgrade keeps existing sign-ins. */
  readonly keepSessions?: boolean;
  /**
   * The archive was just taken from the data being replaced, so its queued work has not run
   * since. Anywhere else queued work is held as uncertain rather than carried out again.
   */
  readonly continuesLiveData?: boolean;
  readonly reason?: string;
  readonly signal?: AbortSignal;
  readonly onPhase?: (phase: RestorePhase) => void | Promise<void>;
}

export interface RestoredTenant {
  readonly id: string;
  readonly sourceId: string;
  readonly engineSchema: number;
  /** Credentials proven to decrypt with the tenant's key. */
  readonly secrets: number;
}

export interface RestoreReport {
  readonly mode: 'full' | 'tenant';
  readonly rehearsal: boolean;
  readonly tenants: readonly RestoredTenant[];
  readonly switchId: string | null;
  readonly sessionsRevoked: number;
}

interface Verified {
  readonly manifest: BackupManifest;
  /** Archived master key or tenant key. Held in memory only. */
  readonly key: Buffer;
}

export async function restoreBackup(options: RestoreOptions): Promise<RestoreReport> {
  const { dataDir } = options;
  await recoverSwitch(dataDir);
  const verified = await verifyBackup(options.archivePath, options.identity, options.signal);
  const { manifest } = verified;
  const full = manifest.mode === 'full';
  let target: Buffer;
  try {
    target = chooseMasterKey(options, verified);
  } catch (error) {
    verified.key.fill(0);
    throw error;
  }
  await options.onPhase?.('verified');

  const maintenance = maintenanceDirectory(dataDir);
  await mkdir(maintenance, { recursive: true, mode: 0o700 });
  // Left behind by an interrupted run; the caller holds the installation lock.
  for (const name of await readdir(maintenance))
    if (name.startsWith('restore-') || name.startsWith('backup-'))
      await rm(path.join(maintenance, name), { recursive: true, force: true });
  await assertFreeSpace(dataDir, manifest);
  const staging = await mkdtemp(path.join(maintenance, 'restore-'));
  const stagedControl = path.join(staging, 'control.db');
  const stagedCredentials = path.join(staging, 'credentials.json');
  const live = controlDatabasePath(dataDir);
  const volumes: { tenantId: string; revision: number }[] = [];
  let store: ControlPlaneStore | undefined;
  let host: TenantDataHost | undefined;
  let installedKey = false;
  let activated = false;

  try {
    let sessionsRevoked = 0;
    let credentials = false;
    let singleTenant: { id: string; key: Buffer } | undefined;
    let prepared = false;
    const restored: RestoredTenant[] = [];
    const firstRevision = await revisionAllocator(dataDir, manifest);

    const prepareControl = async () => {
      if (prepared) return;
      prepared = true;
      if (full) {
        const schema = readControlSchema(stagedControl);
        if (schema !== manifest.controlSchema || schema > CONTROL_PLANE_SCHEMA_VERSION)
          throw new MaintenanceError('CORRUPT', 'The control database does not match its backup.');
        assertDatabaseIntegrity(stagedControl);
      } else if (existsSync(live)) snapshotDatabase(live, stagedControl);
      store = new ControlPlaneStore(stagedControl);
      if (full) {
        if (!target.equals(verified.key)) rekeyControlDatabase(stagedControl, verified.key, target);
        if (!options.keepSessions) sessionsRevoked = revokeRestoredSessions(stagedControl);
        resetWorkerStates(stagedControl);
      } else {
        const source = manifest.tenants[0]!;
        const id = createSingleTenant(store, source, options.slug, target);
        singleTenant = id;
      }
      store.appendAudit({
        actorIdentityId: null,
        authKind: 'local',
        tenantId: singleTenant?.id ?? null,
        action: 'appliance.restore',
        targetType: full ? 'appliance' : 'tenant',
        targetId: singleTenant?.id ?? 'appliance',
        outcome: 'success',
        ipAddress: null,
        requestId: null,
        metadata: { mode: manifest.mode, backupCreatedAt: manifest.createdAt },
      });
      host = options.hostFor(store, target, stagedControl);
      // Every tenant gets a new volume; what the archive records may be another appliance's.
      if (full) host.forgetVolumes(stagedControl);
      await options.onPhase?.('control-staged');
    };

    interface Current {
      readonly source: ArchiveTenant;
      readonly id: string;
      readonly revision: number;
      session: TenantDataSession;
      readonly files: TenantFile[];
    }
    let current: Current | undefined;
    const begin = async (source: ArchiveTenant) => {
      await prepareControl();
      const id = singleTenant?.id ?? source.id;
      // A volume of that name may survive from before a lost control database.
      let revision = firstRevision(id);
      while (await host!.volumeExists(id, revision)) revision += 1;
      writeVolumeRevision(stagedControl, id, revision);
      // Recorded unless the volume turns out to hold somebody's data.
      volumes.push({ tenantId: id, revision });
      const session = await host!.open(id, revision);
      current = { source, id, revision, session, files: [] };
      try {
        await session.call('restore-begin');
      } catch (error) {
        if (/already holds data/.test(String(error))) volumes.pop();
        throw error;
      }
    };
    const writeFileToTenant = async (file: string, chunks: AsyncIterable<Buffer>) => {
      let offset = 0;
      let pending: Buffer[] = [];
      let size = 0;
      const flush = async () => {
        if (!size) return;
        const data = Buffer.concat(pending);
        pending = [];
        size = 0;
        await current!.session.call('restore-write', {
          path: file,
          offset,
          data: data.toString('base64'),
        });
        offset += data.byteLength;
      };
      for await (const chunk of chunks) {
        throwIfAborted(options.signal);
        for (let start = 0; start < chunk.byteLength; start += WRITE_CHUNK_BYTES) {
          const part = chunk.subarray(start, start + WRITE_CHUNK_BYTES);
          pending.push(part);
          size += part.byteLength;
          if (size >= WRITE_CHUNK_BYTES) await flush();
        }
      }
      await flush();
    };
    const finish = async () => {
      if (!current) return;
      const { source, id, revision, files } = current;
      await current.session.call('restore-commit', { files });
      await current.session.close();
      // A fresh worker proves that the volume opens, migrates, and decrypts.
      current.session = await host!.open(id, revision);
      const check = await current.session.call<{ engineSchema: number; secrets: number }>(
        'verify',
        {
          holdQueuedRuns: !options.continuesLiveData,
        },
      );
      await current.session.close();
      if (check.engineSchema !== TENANT_ENGINE_SCHEMA_VERSION)
        throw new MaintenanceError(
          'FAILED',
          `Tenant ${id}: the database is at schema ${check.engineSchema}, not ${TENANT_ENGINE_SCHEMA_VERSION}. Nothing was changed.`,
        );
      current = undefined;
      restored.push({ id, sourceId: source.id, ...check });
      await options.onPhase?.('tenant-restored');
    };

    await readArchive(
      options.archivePath,
      options.identity,
      {
        manifest: (again) => {
          if (JSON.stringify(again) !== JSON.stringify(manifest))
            throw new MaintenanceError('CONFLICT', 'The archive changed during the restore.');
        },
        entry: async (entry, chunks) => {
          throwIfAborted(options.signal);
          if (entry.name === CONTROL_DB_ENTRY) {
            const handle = await open(stagedControl, 'wx', 0o600);
            try {
              for await (const chunk of chunks) await handle.writeFile(chunk);
            } finally {
              await handle.close();
            }
            return;
          }
          if (entry.name === CREDENTIALS_ENTRY) {
            let text = (await bufferEntry(entry.size, chunks)).toString('utf8');
            if (!target.equals(verified.key))
              text = reencryptServerSecrets(
                text,
                verified.key.toString('base64'),
                target.toString('base64'),
              );
            await writeFile(stagedCredentials, text, { flag: 'wx', mode: 0o600 });
            credentials = true;
            return;
          }
          if (!entry.name.startsWith('tenants/')) return;
          const source = manifest.tenants.find((tenant) =>
            entry.name.startsWith(tenantEntryPrefix(tenant.id)),
          )!;
          if (current?.source.id !== source.id) {
            await finish();
            await begin(source);
          }
          const file = entry.name.slice(tenantEntryPrefix(source.id).length);
          if (!full && file === 'credentials.json') {
            const rewritten = reencryptTenantSecrets(
              await bufferEntry(entry.size, chunks),
              verified.key,
              singleTenant!.key,
            );
            current!.files.push({ path: file, ...digestOf(rewritten) });
            await writeFileToTenant(file, one(rewritten));
            return;
          }
          current!.files.push({ path: file, size: entry.size, sha256: entry.sha256 });
          await writeFileToTenant(file, chunks);
        },
      },
      options.signal,
    );
    await finish();
    // Tenants that never stored a file still get their new volume.
    for (const source of manifest.tenants)
      if (!restored.some((tenant) => tenant.sourceId === source.id)) {
        await begin(source);
        await finish();
      }
    await prepareControl();
    singleTenant?.key.fill(0);

    store!.close();
    store = undefined;
    resetWorkerStates(stagedControl);
    sealDatabase(stagedControl);
    assertDatabaseIntegrity(stagedControl);
    await options.onPhase?.('checked');

    let switchId: string | null = null;
    if (!options.rehearse) {
      if (options.installMasterKeyPath) {
        // A file that already holds this key is left over from an interrupted attempt.
        if (!holdsKey(options.installMasterKeyPath, target)) {
          await writeFile(options.installMasterKeyPath, `${target.toString('base64')}\n`, {
            flag: 'wx',
            mode: 0o600,
          });
          installedKey = true;
        }
        // Durable before the commit, after which the data needs this key.
        await syncFile(options.installMasterKeyPath);
        await syncDirectory(path.dirname(options.installMasterKeyPath));
      }
      const record = await activate({
        dataDir,
        reason: options.reason ?? `restore of ${manifest.mode} backup`,
        control: stagedControl,
        credentials: credentials ? stagedCredentials : null,
        stamp: CURRENT_STAMP,
        onStep: (step) => options.onPhase?.(step),
        // From here on the new volumes and the key file belong to the live data.
        onCommit: () => (activated = true),
      });
      switchId = record.id;
      await options.onPhase?.('switched');
    }
    return {
      mode: manifest.mode,
      rehearsal: Boolean(options.rehearse),
      tenants: restored,
      switchId,
      sessionsRevoked,
    };
  } catch (error) {
    throw asMaintenanceError(error);
  } finally {
    // First the workers: the daemon keeps a volume that one of them still has mounted.
    await host?.close().catch(() => undefined);
    store?.close();
    if (!activated) {
      // The live control database and its volumes were never touched.
      for (const { tenantId, revision } of volumes)
        await host?.removeVolume(tenantId, revision).catch((error: unknown) => {
          console.warn(
            `${host!.volumeName(tenantId, revision)} holds restored data and could not be removed; remove it by hand. ${error instanceof Error ? error.message : ''}`,
          );
        });
      if (installedKey) await rm(options.installMasterKeyPath!, { force: true });
    }
    await rm(staging, { recursive: true, force: true });
    if (target !== verified.key) verified.key.fill(0);
  }
}

/** Decrypts and checks the whole archive and its versions without writing anything. */
export async function verifyBackup(
  archivePath: string,
  identity: string,
  signal?: AbortSignal,
): Promise<Verified> {
  let key: Buffer | undefined;
  const manifest = await readArchive(
    archivePath,
    identity,
    {
      manifest: assertRestorable,
      entry: async (entry, chunks, current) => {
        if (
          entry.name === MASTER_KEY_ENTRY ||
          (current.mode === 'tenant' && entry.name === tenantKeyEntry(current.tenants[0]!.id))
        )
          key = await bufferEntry(entry.size, chunks);
      },
    },
    signal,
  );
  if (!key)
    throw new MaintenanceError(
      'MISSING_KEY',
      'The backup does not contain the key that its mode requires.',
    );
  return { manifest, key };
}

function assertRestorable(manifest: BackupManifest): void {
  if (
    manifest.controlSchema > CONTROL_PLANE_SCHEMA_VERSION ||
    manifest.engineSchema > TENANT_ENGINE_SCHEMA_VERSION ||
    manifest.tenants.some((tenant) => tenant.engineSchema > TENANT_ENGINE_SCHEMA_VERSION)
  )
    throw new MaintenanceError(
      'UNSUPPORTED',
      `The backup was written by release ${manifest.appVersion} with a newer schema. Restore it with that release or later.`,
    );
  const names = new Set(manifest.entries.map((entry) => entry.name));
  if (manifest.mode === 'full') {
    if (!names.has(MASTER_KEY_ENTRY) || !names.has(CONTROL_DB_ENTRY))
      throw new MaintenanceError(
        'MISSING_KEY',
        'This full backup lacks its master key or control database.',
      );
  } else if (!names.has(tenantKeyEntry(manifest.tenants[0]!.id)))
    throw new MaintenanceError('MISSING_KEY', 'This tenant backup lacks its tenant key.');
}

function holdsKey(filePath: string, key: Buffer): boolean {
  if (!existsSync(filePath)) return false;
  const stats = lstatSync(filePath);
  return stats.isFile() && readFileSync(filePath, 'utf8').trim() === key.toString('base64');
}

/** Which master key protects the data after the restore; fails before anything changes. */
function chooseMasterKey(options: RestoreOptions, verified: Verified): Buffer {
  const configured = options.configuredMasterKey ?? null;
  const fail = (message: string): never => {
    throw new MaintenanceError('INVALID_INPUT', message);
  };
  if (verified.manifest.mode === 'full') {
    if (options.newMasterKey && options.installMasterKeyPath)
      return fail('Choose either a new master key or installing the archived one, not both.');
    if (options.installMasterKeyPath) {
      if (
        existsSync(options.installMasterKeyPath) &&
        !holdsKey(options.installMasterKeyPath, verified.key)
      )
        throw new MaintenanceError(
          'CONFLICT',
          'The master key file to create already exists and holds something else.',
        );
      return verified.key;
    }
    if (options.newMasterKey) return Buffer.from(options.newMasterKey);
    if (configured?.equals(verified.key)) return verified.key;
    return fail(
      configured
        ? 'The configured master key differs from the one in this backup. Pass --new-master-key-file to re-wrap to the configured key, or --install-master-key to write the archived one.'
        : 'Pass --install-master-key to write the archived master key, or --new-master-key-file to re-wrap to another one.',
    );
  }
  const destination = options.newMasterKey ?? configured;
  if (!destination) return fail('A tenant restore needs the destination appliance master key.');
  const live = controlDatabasePath(options.dataDir);
  if (existsSync(live) && !opensEveryEnvelope(live, destination))
    throw new MaintenanceError(
      'WRONG_KEY',
      'This master key does not open the tenant keys of this installation.',
    );
  return Buffer.from(destination);
}

function opensEveryEnvelope(databasePath: string, masterKey: Buffer): boolean {
  const db = new DatabaseSync(databasePath, { readOnly: true });
  try {
    const rows = db
      .prepare('SELECT tenant_id, encrypted_key FROM tenant_key_envelopes')
      .all() as unknown as { tenant_id: string; encrypted_key: string }[];
    for (const row of rows)
      decryptTenantKeyEnvelope(row.tenant_id, row.encrypted_key, masterKey).fill(0);
    return true;
  } catch {
    return false;
  } finally {
    db.close();
  }
}

/** A revision above every volume that live data or a rollback target may still use. */
async function revisionAllocator(
  dataDir: string,
  manifest: BackupManifest,
): Promise<(tenantId: string) => number> {
  const highest = new Map<string, number>();
  const note = (tenantId: string, revision: number) =>
    highest.set(tenantId, Math.max(revision, highest.get(tenantId) ?? -1));
  const databases = [
    controlDatabasePath(dataDir),
    ...(await readHistory(dataDir)).flatMap((record) =>
      record.control ? [path.join(dataDir, record.control)] : [],
    ),
  ];
  for (const database of databases)
    for (const [tenantId, revision] of tenantRevisions(database)) note(tenantId, revision);
  for (const tenant of manifest.tenants) note(tenant.id, tenant.volumeRevision);
  return (tenantId) => (highest.get(tenantId) ?? 0) + 1;
}

async function assertFreeSpace(dataDir: string, manifest: BackupManifest): Promise<void> {
  const needed =
    manifest.entries.reduce((sum, entry) => sum + entry.size, 0) * 1.1 + 16 * 1024 * 1024;
  const stats = await statfs(dataDir);
  if (stats.bavail * stats.bsize < needed)
    throw new MaintenanceError('NO_SPACE', 'There is not enough free disk space to restore.');
}

function createSingleTenant(
  store: ControlPlaneStore,
  source: ArchiveTenant,
  requested: string | undefined,
  masterKey: Buffer,
): { id: string; key: Buffer } {
  const taken = new Set(store.listTenants().map((tenant) => tenant.slug));
  let slug = requested ?? source.slug;
  if (requested && taken.has(requested))
    throw new MaintenanceError('CONFLICT', 'A tenant with this slug already exists.');
  for (let attempt = 1; taken.has(slug); attempt += 1) {
    const suffix = attempt === 1 ? '-restored' : `-restored-${attempt}`;
    slug = `${source.slug.slice(0, 63 - suffix.length)}${suffix}`;
  }
  return store.transaction(() => {
    const created = store.createTenant({ slug, name: source.name });
    const envelope = createTenantKeyEnvelope(created.id, masterKey);
    store.setTenantKeyEnvelope({
      tenantId: created.id,
      keyVersion: 1,
      encryptedKey: envelope.envelope,
    });
    return { id: created.id, key: envelope.tenantKey };
  });
}

/** Moves a tenant's credential file from its archived key to the new tenant key. */
function reencryptTenantSecrets(file: Buffer, fromKey: Buffer, toKey: Buffer): Buffer {
  if (!file.toString('utf8').trim()) return file;
  const from = createTenantKeyCodec(fromKey);
  const to = createTenantKeyCodec(toKey);
  try {
    const values = JSON.parse(file.toString('utf8')) as Record<string, string>;
    return Buffer.from(
      JSON.stringify(
        Object.fromEntries(
          Object.entries(values).map(([name, value]) => [name, to.encrypt(from.decrypt(value))]),
        ),
      ),
    );
  } finally {
    from.destroy();
    to.destroy();
  }
}

async function bufferEntry(size: number, chunks: AsyncIterable<Buffer>): Promise<Buffer> {
  if (size > MAX_BUFFERED_FILE_BYTES)
    throw new MaintenanceError('UNSUPPORTED', 'A credential entry in the backup is too large.');
  const parts: Buffer[] = [];
  for await (const chunk of chunks) parts.push(Buffer.from(chunk));
  return Buffer.concat(parts);
}

const digestOf = (bytes: Buffer) => ({
  size: bytes.byteLength,
  sha256: createHash('sha256').update(bytes).digest('hex'),
});

async function* one(bytes: Buffer): AsyncGenerator<Buffer> {
  yield bytes;
}
