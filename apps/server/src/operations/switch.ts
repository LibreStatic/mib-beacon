/**
 * The switch between two states of an appliance. Everything is prepared beside the live
 * data. A state has up to three files (control database, which carries the tenant volume
 * revisions, appliance credentials, release stamp), so one rename cannot replace it:
 *
 *   stable     no journal. A failure or crash leaves the OLD state.
 *   committed  maintenance/switch.json exists. Its single atomic write is the point of no
 *              return: the files are moved into place from maintenance/switch-<id>/, and
 *              every move can be repeated. recoverSwitch() finishes it after a crash or an
 *              I/O error, always reaching the NEW state.
 *   stable     the history lists the switch and the journal is removed.
 *
 * Nothing reads the data directory before recoverSwitch() has run. The replaced database
 * stays as a rollback target together with the volumes it references.
 */
import { createHash, randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { copyFile, link, mkdir, open, readdir, readFile, rename, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import {
  decryptTotpSecret,
  encryptTotpSecret,
  rewrapTenantKeyEnvelope,
} from '@mibbeacon/control-plane';

import { MaintenanceError } from './errors';
import {
  controlDatabasePath,
  credentialsPath,
  maintenanceDirectory,
  readStamp,
  readVolumeRevisions,
  syncDirectory,
  writeFileAtomic,
  writeStamp,
  type InstallationStamp,
} from './installation';
import type { TenantDataHost, TenantDataSession } from './tenant-host';
import { recordedScope } from './volumes';

export interface SwitchRecord {
  readonly id: string;
  readonly createdAt: number;
  readonly reason: string;
  /** File names inside the data directory; null when there was nothing to replace. */
  readonly control: string | null;
  readonly credentials: string | null;
  readonly stamp: InstallationStamp | null;
}

const historyPath = (dataDir: string) => path.join(maintenanceDirectory(dataDir), 'history.json');

export async function readHistory(dataDir: string): Promise<SwitchRecord[]> {
  try {
    return JSON.parse(await readFile(historyPath(dataDir), 'utf8')) as SwitchRecord[];
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw new MaintenanceError('CORRUPT', 'The maintenance history file cannot be read.');
  }
}

const writeHistory = (dataDir: string, records: readonly SwitchRecord[]) =>
  writeFileAtomic(historyPath(dataDir), `${JSON.stringify(records, null, 2)}\n`);

/** Folds the write-ahead log into the database so that one file holds everything. */
export function sealDatabase(databasePath: string): void {
  const db = new DatabaseSync(databasePath);
  try {
    db.exec('PRAGMA busy_timeout = 5000; PRAGMA wal_checkpoint(TRUNCATE);');
    db.exec('PRAGMA journal_mode = DELETE;');
  } finally {
    db.close();
  }
}

/** In order; 'committed' and later happen after the point of no return. */
export type SwitchStep =
  'linked' | 'recorded' | 'committed' | 'credentials' | 'control' | 'stamp' | 'history';

export interface SwitchInput {
  readonly dataDir: string;
  readonly reason: string;
  /** Prepared and sealed files; they are renamed into place. */
  readonly control: string;
  readonly credentials?: string | null;
  /** Release state to record for the activated data; null removes the stamp. */
  readonly stamp: InstallationStamp | null;
  readonly onStep?: (step: SwitchStep) => void | Promise<void>;
  /** Called once the switch can no longer be abandoned, even if this function then fails. */
  readonly onCommit?: () => void;
}

interface SwitchJournal {
  readonly record: SwitchRecord;
  readonly stamp: InstallationStamp | null;
  /** SHA-256 of the files the switch replaces, null for a file that did not exist. */
  readonly replaces?: { readonly control: string | null; readonly credentials?: string | null };
}

const fingerprint = async (filePath: string): Promise<string | null> => {
  try {
    return createHash('sha256')
      .update(await readFile(filePath))
      .digest('hex');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
};

const journalPath = (dataDir: string) => path.join(maintenanceDirectory(dataDir), 'switch.json');
const stagingDirectory = (dataDir: string, id: string) =>
  path.join(maintenanceDirectory(dataDir), `switch-${id}`);

export async function syncFile(filePath: string): Promise<void> {
  const handle = await open(filePath, 'r');
  try {
    await handle.sync();
  } finally {
    await handle.close();
  }
}

async function readJson<T>(filePath: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(filePath, 'utf8')) as T;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw new MaintenanceError('CORRUPT', `The maintenance file ${filePath} cannot be read.`);
  }
}

/**
 * A previous release knows no journal: started after an interrupted switch it writes to the
 * live files, which finishing the switch would then overwrite (and its write-ahead log would
 * be replayed into the new database).
 */
async function assertUnchanged(dataDir: string, journal: SwitchJournal): Promise<void> {
  const { record, replaces } = journal;
  if (!replaces) return;
  const staging = stagingDirectory(dataDir, record.id);
  const changed: string[] = [];
  const control = controlDatabasePath(dataDir);
  if (existsSync(path.join(staging, 'control.db'))) {
    if (existsSync(`${control}-wal`) || (await fingerprint(control)) !== replaces.control)
      changed.push('control.db');
  }
  if (
    replaces.credentials !== undefined &&
    existsSync(path.join(staging, 'credentials.json')) &&
    (await fingerprint(credentialsPath(dataDir))) !== replaces.credentials
  )
    changed.push('credentials.json');
  if (changed.length)
    throw new MaintenanceError(
      'CONFLICT',
      `A switch (${record.reason}) is committed but not finished, and ${changed.join(' and ')} changed since, probably because another release ran on this data directory. Nothing was overwritten. To keep the current data and give up the switch, delete ${journalPath(dataDir)} and run the command again.`,
    );
}

async function sameFile(left: string, right: string): Promise<boolean> {
  const inode = async (file: string) => (await stat(file).catch(() => null))?.ino;
  const found = await inode(left);
  return found !== undefined && found === (await inode(right));
}

/**
 * The releases without a journal recorded a switch in the history first and moved the files
 * afterwards. A record whose rollback copy still is the live database never happened.
 */
async function discardUnjournaledSwitch(dataDir: string): Promise<void> {
  const isLink = async (live: string, name: string | null) =>
    name !== null && (await sameFile(live, path.join(dataDir, name)));
  const history = await readHistory(dataDir);
  const control = controlDatabasePath(dataDir);
  for (const record of history) {
    if (!(await isLink(control, record.control))) continue;
    const credentials = credentialsPath(dataDir);
    if (record.credentials && !(await isLink(credentials, record.credentials))) {
      // Still staged means never moved; the server may have rewritten the live file since.
      const maintenance = maintenanceDirectory(dataDir);
      const staged = (await readdir(maintenance).catch(() => [])).some(
        (name) =>
          name === 'rotate-credentials.json' ||
          (name.startsWith('restore-') &&
            existsSync(path.join(maintenance, name, 'credentials.json'))),
      );
      if (!staged)
        throw new MaintenanceError(
          'CONFLICT',
          `An earlier release was interrupted during "${record.reason}": credentials.json was replaced but control.db was not. Copy ${record.credentials} over credentials.json in ${dataDir}, then run the command again.`,
        );
    }
    await writeHistory(
      dataDir,
      (await readHistory(dataDir)).filter((item) => item.id !== record.id),
    );
    // Only links to the live files are removed; any other copy stays.
    if (await isLink(credentials, record.credentials))
      await rm(path.join(dataDir, record.credentials!), { force: true });
    await rm(path.join(dataDir, record.control!), { force: true });
    console.warn(
      `An earlier release was interrupted during "${record.reason}" before it changed anything; that switch is discarded.`,
    );
  }
}

/** Every step can be repeated, so a crash in the middle is repaired by running it again. */
async function apply(
  dataDir: string,
  journal: SwitchJournal,
  onStep?: SwitchInput['onStep'],
): Promise<void> {
  const { record, stamp } = journal;
  const staging = stagingDirectory(dataDir, record.id);
  // The journal must be durable before any live file changes.
  await syncDirectory(maintenanceDirectory(dataDir));
  await assertUnchanged(dataDir, journal);
  const move = async (name: string, destination: string) => {
    const source = path.join(staging, name);
    if (existsSync(source)) await rename(source, destination);
  };
  await move('credentials.json', credentialsPath(dataDir));
  await onStep?.('credentials');
  await move('control.db', controlDatabasePath(dataDir));
  await onStep?.('control');
  if (stamp) await writeStamp(dataDir, stamp);
  else await rm(path.join(dataDir, 'installation.json'), { force: true });
  await onStep?.('stamp');
  const history = await readHistory(dataDir);
  if (!history.some((item) => item.id === record.id))
    await writeHistory(dataDir, [...history, record]);
  await onStep?.('history');
  await syncDirectory(dataDir);
  await rm(journalPath(dataDir), { force: true });
  await syncDirectory(maintenanceDirectory(dataDir));
  await rm(staging, { recursive: true, force: true });
}

/**
 * Brings the data directory to a consistent state: finishes a committed switch, discards
 * one that never committed, and completes the history part of a cleanup. Must run while
 * holding the installation lock, before anything reads the data.
 */
export async function recoverSwitch(dataDir: string): Promise<void> {
  const journal = await readJson<SwitchJournal>(journalPath(dataDir));
  if (journal) await apply(dataDir, journal);
  else await discardUnjournaledSwitch(dataDir);
  const names = await readdir(maintenanceDirectory(dataDir)).catch(() => []);
  const abandoned = names.filter((name) => name.startsWith('switch-') && name !== 'switch.json');
  if (abandoned.length) {
    const known = new Set((await readHistory(dataDir)).map((record) => record.id));
    for (const name of abandoned) {
      const id = name.slice('switch-'.length);
      if (!known.has(id))
        for (const base of ['control.db', 'credentials.json']) {
          // Only a second name of the live file goes. A switch that was given up half way
          // may hold the only copy of the replaced one.
          const copy = path.join(dataDir, `${base}.rollback-${id}`);
          if (await sameFile(copy, path.join(dataDir, base))) await rm(copy, { force: true });
        }
      await rm(path.join(maintenanceDirectory(dataDir), name), { recursive: true, force: true });
    }
  }
  await forgetCleanedRecords(dataDir);
}

/** Must run while holding the installation lock. */
export async function activate(input: SwitchInput): Promise<SwitchRecord> {
  const { dataDir } = input;
  await recoverSwitch(dataDir);
  const createdAt = Date.now();
  const id = `${new Date(createdAt).toISOString().replace(/[-:.]/g, '')}-${randomBytes(3).toString('hex')}`;
  const keep = async (live: string, apply: boolean) => {
    if (!apply || !existsSync(live)) return null;
    const name = `${path.basename(live)}.rollback-${id}`;
    await link(live, path.join(dataDir, name));
    return name;
  };
  const staging = stagingDirectory(dataDir, id);
  await mkdir(staging, { recursive: true, mode: 0o700 });
  const control = controlDatabasePath(dataDir);
  if (existsSync(control)) sealDatabase(control);
  const record: SwitchRecord = {
    id,
    createdAt,
    reason: input.reason,
    control: await keep(control, true),
    credentials: await keep(credentialsPath(dataDir), Boolean(input.credentials)),
    stamp: readStamp(dataDir),
  };
  await input.onStep?.('linked');
  const stage = async (source: string, name: string) => {
    const destination = path.join(staging, name);
    await rename(source, destination);
    await syncFile(destination);
  };
  if (input.credentials) await stage(input.credentials, 'credentials.json');
  await stage(input.control, 'control.db');
  await syncDirectory(staging);
  await syncDirectory(dataDir);
  await input.onStep?.('recorded');
  const journal: SwitchJournal = {
    record,
    stamp: input.stamp,
    replaces: {
      control: await fingerprint(control),
      ...(input.credentials ? { credentials: await fingerprint(credentialsPath(dataDir)) } : {}),
    },
  };
  try {
    await writeFileAtomic(journalPath(dataDir), `${JSON.stringify(journal)}\n`);
  } catch (error) {
    // Failing after the rename, the journal is there and the switch is committed.
    if (!existsSync(journalPath(dataDir))) throw error;
  }
  input.onCommit?.();
  try {
    await input.onStep?.('committed');
    await apply(dataDir, journal, input.onStep);
  } catch (error) {
    throw new MaintenanceError(
      'FAILED',
      `The switch is committed but not finished: ${error instanceof Error ? error.message : 'unknown error'}. Fix the cause; the next maintenance command or server start completes it.`,
    );
  }
  return record;
}

export interface StaleVolume {
  readonly tenantId: string;
  readonly revision: number;
}

export interface RollbackOptions {
  /**
   * The volumes that a rollback makes live again are copies from the past. Their queued
   * work must be held before they are used; `database` is the control database that
   * references them.
   */
  readonly holdQueuedRuns: (database: string, volumes: readonly StaleVolume[]) => Promise<void>;
  readonly onStep?: SwitchInput['onStep'];
}

/**
 * Holds queued runs through one worker per volume, started for the older database. A tenant
 * named in `skip` whose queue cannot be held does not stop the others.
 */
export function holdThroughWorkers(
  open: (database: string) => { host: TenantDataHost; close: () => void },
  skip: ReadonlySet<string> = new Set(),
): RollbackOptions['holdQueuedRuns'] {
  return async (database, volumes) => {
    const { host, close } = open(database);
    try {
      for (const { tenantId, revision } of volumes) {
        let session: TenantDataSession | undefined;
        try {
          session = await host.open(tenantId, revision);
          await session.call('hold-queue');
          await session.close();
        } catch (error) {
          await session?.close().catch(() => undefined);
          const message = error instanceof Error ? error.message : 'unknown error';
          if (!skip.has(tenantId))
            throw new MaintenanceError(
              error instanceof MaintenanceError ? error.code : 'FAILED',
              `${message} To roll back without holding the queue of this tenant, pass --skip-tenant ${tenantId}.`,
            );
          console.warn(
            `Warning: the queued work of tenant ${tenantId} was not held (${message}). Check or restore this tenant before using it: work queued in the older data may run again.`,
          );
        }
      }
    } finally {
      await host.close();
      close();
    }
  };
}

/** Returns to the data that the most recent switch replaced. */
export async function rollbackSwitch(
  dataDir: string,
  options: RollbackOptions,
): Promise<SwitchRecord> {
  await recoverSwitch(dataDir);
  const last = (await readHistory(dataDir)).at(-1);
  if (!last?.control || !existsSync(path.join(dataDir, last.control)))
    throw new MaintenanceError('NOT_FOUND', 'There is no previous state to roll back to.');
  const staged = async (name: string) => {
    const copy = path.join(maintenanceDirectory(dataDir), `${name}.staged`);
    await rm(copy, { force: true });
    // A copy: the server will write to the live database, not to the rollback target.
    await copyFile(path.join(dataDir, name), copy);
    return copy;
  };
  const current = tenantRevisions(controlDatabasePath(dataDir));
  const target = path.join(dataDir, last.control);
  const stale = [...tenantRevisions(target)]
    .filter(
      ([tenantId, revision]) =>
        current.get(tenantId) !== revision ||
        recordedScope(controlDatabasePath(dataDir), tenantId, revision) !==
          recordedScope(target, tenantId, revision),
    )
    .map(([tenantId, revision]) => ({ tenantId, revision }));
  if (stale.length) await options.holdQueuedRuns(await staged(last.control), stale);
  // Rolling back is itself a switch, so it can be undone the same way.
  return activate({
    dataDir,
    reason: `rollback of ${last.id}`,
    control: await staged(last.control),
    credentials: last.credentials ? await staged(last.credentials) : null,
    stamp: last.stamp,
    onStep: options.onStep,
  });
}

interface CleanupJournal {
  readonly forget: readonly string[];
  readonly volumes: readonly (StaleVolume & { readonly scope?: string })[];
  readonly files: readonly string[];
}

const cleanupPath = (dataDir: string) => path.join(maintenanceDirectory(dataDir), 'cleanup.json');

async function forgetCleanedRecords(dataDir: string): Promise<void> {
  const journal = await readJson<CleanupJournal>(cleanupPath(dataDir));
  if (!journal) return;
  const forget = new Set(journal.forget);
  const history = await readHistory(dataDir);
  if (history.some((record) => forget.has(record.id)))
    await writeHistory(
      dataDir,
      history.filter((record) => !forget.has(record.id)),
    );
}

/**
 * Deletes rollback targets beyond the newest `keep`, and every tenant volume of this
 * appliance that no remaining database references. A volume is its own if the name carries
 * its ID or one of its databases records it; others are reported and left alone. The plan is journaled and the history is shortened before
 * anything is deleted, so it never offers a rollback to missing data; an interrupted run
 * is completed by the next one.
 */
export async function cleanupRollbackTargets(
  dataDir: string,
  host: TenantDataHost,
  keep: number,
): Promise<{ removedRecords: number; removedVolumes: number; unownedVolumes?: string[] }> {
  if (!Number.isSafeInteger(keep) || keep < 0)
    throw new MaintenanceError(
      'INVALID_INPUT',
      'The number of rollback targets to keep is invalid.',
    );
  await recoverSwitch(dataDir);
  const pending = await readJson<CleanupJournal>(cleanupPath(dataDir));
  const records = await readHistory(dataDir);
  const kept = keep ? records.slice(-keep) : [];
  const removed = records.slice(0, records.length - kept.length);
  const databases = (items: readonly SwitchRecord[]) =>
    items.flatMap((item) => (item.control ? [path.join(dataDir, item.control)] : []));
  const key = (volume: StaleVolume & { scope: string }) =>
    `${volume.tenantId}:${volume.revision}:${volume.scope}`;
  const used = (database: string) => {
    const recorded = host.volumesOf(database);
    return [...tenantRevisions(database)].map(([tenantId, revision]) => ({
      tenantId,
      revision,
      scope:
        recorded.find((item) => item.tenantId === tenantId && item.revision === revision)?.scope ??
        host.ownScope,
    }));
  };
  const referenced = new Set(
    [controlDatabasePath(dataDir), ...databases(kept)].flatMap(used).map(key),
  );
  const highest = new Map<string, number>();
  const volumes = new Map<string, StaleVolume & { scope: string }>();
  const note = (volume: StaleVolume & { scope: string }) => volumes.set(key(volume), volume);
  for (const volume of pending?.volumes ?? [])
    note({ ...volume, scope: volume.scope ?? host.ownScope });
  for (const database of [controlDatabasePath(dataDir), ...databases(records)]) {
    for (const volume of [...host.volumesOf(database), ...used(database)]) note(volume);
    for (const [tenantId, revision] of tenantRevisions(database))
      highest.set(tenantId, Math.max(revision, highest.get(tenantId) ?? 0));
  }
  const every = [...highest].flatMap(([tenantId, top]) =>
    Array.from({ length: top + 1 }, (_, revision) => ({ tenantId, revision })),
  );
  // A name with this appliance's ID is its own, whether or not a database still mentions it.
  for (const volume of every) note({ ...volume, scope: host.ownScope });
  for (const item of referenced) volumes.delete(item);
  const unownedVolumes: string[] = [];
  if (host.ownScope)
    for (const volume of every) {
      const unscoped = { ...volume, scope: '' };
      if (volumes.has(key(unscoped)) || referenced.has(key(unscoped))) continue;
      if (await host.volumeExists(volume.tenantId, volume.revision, ''))
        unownedVolumes.push(host.volumeName(volume.tenantId, volume.revision, ''));
    }
  const journal: CleanupJournal = {
    forget: removed.map((record) => record.id),
    volumes: [...volumes.values()],
    files: [
      ...(pending?.files ?? []),
      ...removed.flatMap((record) =>
        [record.control, record.credentials].filter((name): name is string => Boolean(name)),
      ),
    ],
  };
  await mkdir(maintenanceDirectory(dataDir), { recursive: true, mode: 0o700 });
  await writeFileAtomic(cleanupPath(dataDir), `${JSON.stringify(journal)}\n`);
  await forgetCleanedRecords(dataDir);
  let removedVolumes = 0;
  for (const { tenantId, revision, scope } of journal.volumes) {
    if (!(await host.volumeExists(tenantId, revision, scope))) continue;
    await host.removeVolume(tenantId, revision, scope);
    removedVolumes += 1;
  }
  for (const name of journal.files) await rm(path.join(dataDir, name), { force: true });
  await rm(cleanupPath(dataDir), { force: true });
  return {
    removedRecords: removed.length,
    removedVolumes,
    ...(unownedVolumes.length ? { unownedVolumes } : {}),
  };
}

/** Every tenant in a control database with the volume revision it uses. */
export function tenantRevisions(databasePath: string): Map<string, number> {
  if (!existsSync(databasePath)) return new Map();
  const revisions = readVolumeRevisions(databasePath);
  const db = new DatabaseSync(databasePath);
  try {
    const table = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'tenants'")
      .get();
    if (!table) return new Map();
    const rows = db.prepare('SELECT id FROM tenants').all() as unknown as { id: string }[];
    return new Map(rows.map(({ id }) => [id, revisions.get(id) ?? 0]));
  } finally {
    db.close();
  }
}

/** Re-wraps every secret that the appliance master key protects, in one transaction. */
export function rekeyControlDatabase(databasePath: string, from: Buffer, to: Buffer): void {
  const db = new DatabaseSync(databasePath);
  const tables = new Set(
    (
      db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]
    ).map((row) => row.name),
  );
  const reseal = (value: string) =>
    encryptTotpSecret(decryptTotpSecret(value, from), to).ciphertext;
  db.exec('BEGIN IMMEDIATE');
  try {
    if (tables.has('tenant_key_envelopes')) {
      const update = db.prepare(
        'UPDATE tenant_key_envelopes SET encrypted_key = ?, rotated_at = ? WHERE tenant_id = ?',
      );
      for (const row of db
        .prepare('SELECT tenant_id, encrypted_key FROM tenant_key_envelopes')
        .all() as unknown as { tenant_id: string; encrypted_key: string }[])
        update.run(
          rewrapTenantKeyEnvelope(row.tenant_id, row.encrypted_key, from, to),
          Date.now(),
          row.tenant_id,
        );
    }
    if (tables.has('totp_factors')) {
      const update = db.prepare(
        'UPDATE totp_factors SET encrypted_secret = ? WHERE identity_id = ?',
      );
      for (const row of db
        .prepare('SELECT identity_id, encrypted_secret FROM totp_factors')
        .all() as unknown as { identity_id: string; encrypted_secret: string }[])
        update.run(reseal(row.encrypted_secret), row.identity_id);
    }
    if (tables.has('oidc_providers')) {
      const update = db.prepare(
        'UPDATE oidc_providers SET encrypted_client_secret = ?, config_json = ? WHERE id = ?',
      );
      for (const row of db
        .prepare('SELECT id, encrypted_client_secret, config_json FROM oidc_providers')
        .all() as unknown as {
        id: string;
        encrypted_client_secret: string | null;
        config_json: string;
      }[]) {
        const config = JSON.parse(row.config_json) as { draftSecret?: string | null };
        if (config.draftSecret) config.draftSecret = reseal(config.draftSecret);
        update.run(
          row.encrypted_client_secret ? reseal(row.encrypted_client_secret) : null,
          JSON.stringify(config),
          row.id,
        );
      }
    }
    db.exec('COMMIT');
  } catch {
    db.exec('ROLLBACK');
    throw new MaintenanceError(
      'WRONG_KEY',
      'The current master key cannot open every stored secret; nothing was changed.',
    );
  } finally {
    db.close();
  }
}

/** Sessions, one-time tokens, and worker states never survive a restore. */
export function revokeRestoredSessions(databasePath: string): number {
  const db = new DatabaseSync(databasePath);
  try {
    const revoked = db
      .prepare('UPDATE sessions SET revoked_at = ? WHERE revoked_at IS NULL')
      .run(Date.now());
    db.exec('DELETE FROM bootstrap_tokens;');
    return Number(revoked.changes);
  } finally {
    db.close();
  }
}

export function resetWorkerStates(databasePath: string): void {
  const db = new DatabaseSync(databasePath);
  try {
    db.exec(
      "UPDATE worker_lifecycle_states SET state = 'stopped', reason = 'restored' WHERE state != 'quarantined';",
    );
  } finally {
    db.close();
  }
}
