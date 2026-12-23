/**
 * Consistent encrypted backup of a running or stopped appliance. The control database and
 * every tenant are snapshotted while control-plane writes are held; streaming the
 * snapshots into the archive happens afterwards, without blocking anyone.
 */
import { createHash, randomBytes } from 'node:crypto';
import { createReadStream, existsSync } from 'node:fs';
import {
  copyFile,
  link,
  mkdir,
  mkdtemp,
  open,
  readdir,
  rm,
  type FileHandle,
} from 'node:fs/promises';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { decryptTenantKeyEnvelope, TENANT_KEY_ENVELOPE_VERSION } from '@mibbeacon/control-plane';

import { streamTenantCheckpoint, CHECKPOINT_BYTES_CEILING } from '../workers/checkpoint';
import {
  hashFile,
  snapshotDatabase,
  TENANT_ENGINE_SCHEMA_VERSION,
  type TenantSnapshot,
} from '../workers/worker-checkpoint';
import {
  ARCHIVE_FORMAT,
  ARCHIVE_FORMAT_VERSION,
  assertRecipients,
  CONTROL_DB_ENTRY,
  CREDENTIALS_ENTRY,
  MASTER_KEY_ENTRY,
  tenantEntryPrefix,
  tenantKeyEntry,
  throwIfAborted,
  writeArchive,
  type ArchiveDigest,
  type ArchiveEntry,
  type ArchiveTenant,
  type BackupManifest,
} from './archive';
import { MaintenanceError } from './errors';
import {
  APP_VERSION,
  controlDatabasePath,
  credentialsPath,
  maintenanceDirectory,
  readControlSchema,
  readVolumeRevisions,
  syncDirectory,
  writeFileAtomic,
  type MaintenanceGate,
} from './installation';
import type { TenantDataHost, TenantDataSession } from './tenant-host';

export const BACKUP_EXTENSION = '.mbbak';
export const DEFAULT_BACKUP_KEEP = 7;
const DEFAULT_CHECKPOINT_TIMEOUT_MS = 60_000;
const FILE_STREAM_TIMEOUT_MS = 2 * 60 * 60_000;

export interface BackupOptions {
  readonly dataDir: string;
  readonly masterKey: Uint8Array;
  readonly host: TenantDataHost;
  readonly recipients: readonly string[];
  readonly outputDirectory: string;
  /** Limits the backup to one tenant; it then holds no appliance-wide key or data. */
  readonly tenantId?: string;
  /** Archives of the same kind to retain, including the new one. 0 keeps all. */
  readonly keep?: number;
  readonly gate?: MaintenanceGate;
  readonly signal?: AbortSignal;
  readonly checkpointTimeoutMs?: number;
  readonly now?: () => number;
}

export interface BackupResult extends ArchiveDigest {
  readonly path: string;
  readonly mode: 'full' | 'tenant';
  readonly createdAt: number;
  readonly tenants: number;
  /** Non-regular files found in tenant volumes and left out. */
  readonly skippedFiles: number;
  readonly pruned: readonly string[];
}

interface TenantRecord {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly envelope: string;
}

export async function createBackup(options: BackupOptions): Promise<BackupResult> {
  assertRecipients(options.recipients);
  const createdAt = (options.now ?? Date.now)();
  const mode = options.tenantId ? 'tenant' : 'full';
  const timeout = options.checkpointTimeoutMs ?? DEFAULT_CHECKPOINT_TIMEOUT_MS;
  const database = controlDatabasePath(options.dataDir);
  if (!existsSync(database))
    throw new MaintenanceError('NOT_FOUND', 'There is no appliance data to back up.');
  await mkdir(maintenanceDirectory(options.dataDir), { recursive: true, mode: 0o700 });
  await mkdir(options.outputDirectory, { recursive: true, mode: 0o700 });
  const staging = await mkdtemp(path.join(maintenanceDirectory(options.dataDir), 'backup-'));
  const prepared = new Map<string, { revision: number; snapshot: TenantSnapshot }>();
  const tenantKeys: Buffer[] = [];
  let session: { tenantId: string; value: TenantDataSession } | undefined;
  const closeSession = async () => {
    const current = session;
    session = undefined;
    await current?.value.close();
  };
  const sessionFor = async (tenantId: string, revision: number) => {
    if (session?.tenantId !== tenantId) {
      await closeSession();
      session = { tenantId, value: await options.host.open(tenantId, revision) };
    }
    return session.value;
  };

  try {
    const controlCopy = path.join(staging, 'control.db');
    const credentialsCopy = path.join(staging, 'credentials.json');
    let tenants: TenantRecord[] = [];
    const consistencyPoint = async () => {
      snapshotDatabase(database, controlCopy);
      if (mode === 'full' && existsSync(credentialsPath(options.dataDir)))
        await copyFile(credentialsPath(options.dataDir), credentialsCopy);
      tenants = readTenants(controlCopy);
      if (options.tenantId) {
        tenants = tenants.filter((tenant) => tenant.id === options.tenantId!.toLowerCase());
        if (!tenants.length) throw new MaintenanceError('NOT_FOUND', 'The tenant does not exist.');
      }
      const revisions = readVolumeRevisions(controlCopy);
      for (const tenant of tenants) {
        throwIfAborted(options.signal);
        const revision = revisions.get(tenant.id) ?? 0;
        const value = await sessionFor(tenant.id, revision);
        const snapshot = await value.call<TenantSnapshot>('snapshot', { deadlineMs: timeout });
        prepared.set(tenant.id, { revision, snapshot });
        await closeSession();
      }
    };
    if (options.gate) await options.gate.hold(consistencyPoint);
    else await consistencyPoint();

    const entries: ArchiveEntry[] = [];
    const sources = new Map<string, () => AsyncIterable<Uint8Array>>();
    const addBytes = (name: string, bytes: Buffer) => {
      entries.push({
        name,
        size: bytes.byteLength,
        sha256: createHash('sha256').update(bytes).digest('hex'),
      });
      sources.set(name, async function* () {
        yield bytes;
      });
    };
    const addFile = async (name: string, filePath: string) => {
      entries.push({ name, ...(await hashFile(filePath)) });
      sources.set(name, () => createReadStream(filePath));
    };

    if (mode === 'full') {
      const masterKey = Buffer.from(options.masterKey);
      tenantKeys.push(masterKey);
      // A key that cannot open the envelopes would produce an unrestorable backup.
      for (const tenant of tenants) openTenantKey(tenant, masterKey).fill(0);
      addBytes(MASTER_KEY_ENTRY, masterKey);
      await addFile(CONTROL_DB_ENTRY, controlCopy);
      if (existsSync(credentialsCopy)) await addFile(CREDENTIALS_ENTRY, credentialsCopy);
    } else {
      const tenantKey = openTenantKey(tenants[0]!, options.masterKey);
      tenantKeys.push(tenantKey);
      addBytes(tenantKeyEntry(tenants[0]!.id), tenantKey);
    }

    let skippedFiles = 0;
    for (const tenant of tenants) {
      const { revision, snapshot } = prepared.get(tenant.id)!;
      skippedFiles += snapshot.skipped;
      for (const file of snapshot.files) {
        const name = `${tenantEntryPrefix(tenant.id)}${file.path}`;
        entries.push({ name, size: file.size, sha256: file.sha256 });
        sources.set(name, () =>
          streamSnapshotFile(tenant.id, file.path, () => sessionFor(tenant.id, revision)),
        );
      }
    }

    const manifest: BackupManifest = {
      format: ARCHIVE_FORMAT,
      formatVersion: ARCHIVE_FORMAT_VERSION,
      appVersion: APP_VERSION,
      createdAt,
      mode,
      controlSchema: readControlSchema(controlCopy),
      engineSchema: TENANT_ENGINE_SCHEMA_VERSION,
      keyEnvelopeVersion: TENANT_KEY_ENVELOPE_VERSION,
      tenants: tenants.map((tenant): ArchiveTenant => {
        const { revision, snapshot } = prepared.get(tenant.id)!;
        return {
          id: tenant.id,
          slug: tenant.slug,
          name: tenant.name,
          engineSchema: snapshot.engineSchema,
          volumeRevision: revision,
        };
      }),
      entries,
    };

    const kind = options.tenantId ? `tenant-${tenants[0]!.id}` : 'full';
    const stamp = new Date(createdAt).toISOString().replace(/[-:.]/g, '');
    const target = path.join(
      options.outputDirectory,
      `mibbeacon-${kind}-${stamp}${BACKUP_EXTENSION}`,
    );
    const digest = await writeNewFile(target, (handle) =>
      writeArchive(
        handle,
        options.recipients,
        manifest,
        (entry) => sources.get(entry.name)!(),
        options.signal,
      ),
    );
    await writeFileAtomic(`${target}.sha256`, `${digest.sha256}  ${path.basename(target)}\n`);
    const pruned = await pruneBackups(options.outputDirectory, kind, options.keep ?? 0);
    return {
      ...digest,
      path: target,
      mode,
      createdAt,
      tenants: tenants.length,
      skippedFiles,
      pruned,
    };
  } catch (error) {
    throw asMaintenanceError(error);
  } finally {
    for (const key of tenantKeys) key.fill(0);
    // Snapshots live in the tenant volumes; remove them whatever happened.
    for (const [tenantId, { revision }] of prepared) {
      try {
        await (await sessionFor(tenantId, revision)).call('release');
      } catch {
        // The next checkpoint of this tenant removes a stale snapshot.
      }
    }
    await closeSession().catch(() => undefined);
    await rm(staging, { recursive: true, force: true });
  }
}

/** Bounded, offset-checked, digest-verified stream of one worker snapshot file. */
async function* streamSnapshotFile(
  tenantId: string,
  file: string,
  session: () => Promise<TenantDataSession>,
): AsyncGenerator<Uint8Array> {
  const worker = await session();
  const channel = new TransformStream<Uint8Array, Uint8Array>();
  const writer = channel.writable.getWriter();
  // The checkpoint reports a generic failure; keep the cause (a full disk, a lost worker).
  let failure: unknown;
  const done = streamTenantCheckpoint(
    {
      quiesce: async () => undefined,
      readChunk: async (offset) => {
        let chunk: { data: string; done: boolean };
        try {
          chunk = await worker.call('read', { path: file, offset });
        } catch (error) {
          failure = error;
          throw error;
        }
        return { offset, data: Buffer.from(chunk.data, 'base64'), done: chunk.done };
      },
      resume: async () => undefined,
    },
    {
      tenantId,
      deadlineAt: Date.now() + FILE_STREAM_TIMEOUT_MS,
      chunkBytes: 1024 * 1024,
      maxBytes: CHECKPOINT_BYTES_CEILING,
      onChunk: (chunk) => writer.write(chunk),
    },
  ).then(
    () => writer.close(),
    (error: unknown) => writer.abort(failure ?? error),
  );
  // Surfaces through the readable side.
  done.catch(() => undefined);
  const reader = channel.readable.getReader();
  try {
    for (;;) {
      const next = await reader.read();
      if (next.done) break;
      yield next.value;
    }
    await done;
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}

function openTenantKey(tenant: TenantRecord, masterKey: Uint8Array): Buffer {
  try {
    return decryptTenantKeyEnvelope(tenant.id, tenant.envelope, masterKey);
  } catch {
    throw new MaintenanceError(
      'WRONG_KEY',
      `The configured master key cannot open the key of tenant ${tenant.id}.`,
    );
  }
}

function readTenants(databasePath: string): TenantRecord[] {
  const db = new DatabaseSync(databasePath, { readOnly: true });
  try {
    const rows = db
      .prepare(
        `SELECT t.id, t.slug, t.name, k.encrypted_key AS envelope
         FROM tenants t LEFT JOIN tenant_key_envelopes k ON k.tenant_id = t.id
         ORDER BY t.id`,
      )
      .all() as unknown as (Omit<TenantRecord, 'envelope'> & { envelope: string | null })[];
    return rows.map((row) => {
      if (!row.envelope)
        throw new MaintenanceError('MISSING_KEY', `Tenant ${row.id} has no key envelope.`);
      return { id: row.id, slug: row.slug, name: row.name, envelope: row.envelope };
    });
  } finally {
    db.close();
  }
}

/** Creates a file that appears only when complete and never replaces an existing one. */
export async function writeNewFile(
  target: string,
  write: (handle: FileHandle) => Promise<ArchiveDigest>,
): Promise<ArchiveDigest> {
  const partial = `${target}.${randomBytes(6).toString('hex')}.partial`;
  const handle = await open(partial, 'wx', 0o600);
  try {
    const digest = await write(handle);
    await handle.sync();
    const written = await hashFile(partial);
    if (written.sha256 !== digest.sha256 || written.size !== digest.bytes)
      throw new MaintenanceError('FAILED', 'The archive on disk does not match what was written.');
    try {
      await link(partial, target);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
      throw new MaintenanceError('CONFLICT', 'A backup with this name already exists.');
    }
    await syncDirectory(path.dirname(target));
    return digest;
  } finally {
    await handle.close();
    await rm(partial, { force: true });
  }
}

export function asMaintenanceError(error: unknown): MaintenanceError {
  if (error instanceof MaintenanceError) return error;
  const code = (error as NodeJS.ErrnoException)?.code;
  const message = error instanceof Error ? error.message : 'unknown error';
  if (code === 'ENOSPC' || code === 'EDQUOT' || /disk is full/i.test(message))
    return new MaintenanceError('NO_SPACE', 'There is not enough free disk space.');
  return new MaintenanceError('FAILED', message);
}

export const ARCHIVE_NAME = /^mibbeacon-(full|tenant-[0-9a-f-]{36})-(\d{8}T\d{9}Z)\.mbbak$/;

export async function listBackupFiles(
  directory: string,
): Promise<{ name: string; kind: string; createdAt: string }[]> {
  const names = await readdir(directory).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return [] as string[];
    throw error;
  });
  return names
    .map((name) => {
      const match = name.match(ARCHIVE_NAME);
      return match ? { name, kind: match[1]!, createdAt: match[2]! } : null;
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((left, right) => (left.createdAt < right.createdAt ? 1 : -1));
}

/** Removes the oldest archives of one kind, keeping the newest `keep`. */
export async function pruneBackups(
  directory: string,
  kind: string,
  keep: number,
): Promise<string[]> {
  if (!Number.isSafeInteger(keep) || keep <= 0) return [];
  const old = (await listBackupFiles(directory)).filter((item) => item.kind === kind).slice(keep);
  for (const { name } of old) {
    await rm(path.join(directory, name), { force: true });
    await rm(path.join(directory, `${name}.sha256`), { force: true });
  }
  return old.map((item) => item.name);
}
