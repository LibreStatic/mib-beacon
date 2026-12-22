/**
 * The atomic switch. Everything is prepared beside the live data; activating it is one
 * rename of the control database, which carries the tenant volume revisions. The replaced
 * database stays as a rollback target together with the volumes it references.
 */
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { link, readFile, rename, rm } from 'node:fs/promises';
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
import type { TenantDataHost } from './tenant-host';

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

export type SwitchStep = 'linked' | 'recorded';

export interface SwitchInput {
  readonly dataDir: string;
  readonly reason: string;
  /** Prepared and sealed files; they are renamed into place. */
  readonly control: string;
  readonly credentials?: string | null;
  /** Release state to record for the activated data; null removes the stamp. */
  readonly stamp: InstallationStamp | null;
  readonly onStep?: (step: SwitchStep) => void | Promise<void>;
}

/** Must run while holding the installation lock. */
export async function activate(input: SwitchInput): Promise<SwitchRecord> {
  const { dataDir } = input;
  const createdAt = Date.now();
  const id = `${new Date(createdAt).toISOString().replace(/[-:.]/g, '')}-${randomBytes(3).toString('hex')}`;
  const keep = async (live: string, apply: boolean) => {
    if (!apply || !existsSync(live)) return null;
    const name = `${path.basename(live)}.rollback-${id}`;
    await link(live, path.join(dataDir, name));
    return name;
  };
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
  // Recorded first: a crash before the rename leaves a record equal to the live data.
  await writeHistory(dataDir, [...(await readHistory(dataDir)), record]);
  await input.onStep?.('recorded');
  if (input.credentials) await rename(input.credentials, credentialsPath(dataDir));
  await rename(input.control, control);
  if (input.stamp) await writeStamp(dataDir, input.stamp);
  else await rm(path.join(dataDir, 'installation.json'), { force: true });
  await syncDirectory(dataDir);
  return record;
}

/** Returns to the data that the most recent switch replaced. */
export async function rollbackSwitch(dataDir: string): Promise<SwitchRecord> {
  const last = (await readHistory(dataDir)).at(-1);
  if (!last?.control || !existsSync(path.join(dataDir, last.control)))
    throw new MaintenanceError('NOT_FOUND', 'There is no previous state to roll back to.');
  const staged = async (name: string) => {
    const copy = path.join(maintenanceDirectory(dataDir), `${name}.staged`);
    await rm(copy, { force: true });
    await link(path.join(dataDir, name), copy);
    return copy;
  };
  // Rolling back is itself a switch, so it can be undone the same way.
  return activate({
    dataDir,
    reason: `rollback of ${last.id}`,
    control: await staged(last.control),
    credentials: last.credentials ? await staged(last.credentials) : null,
    stamp: last.stamp,
  });
}

/**
 * Deletes rollback targets beyond the newest `keep`, and every tenant volume that no
 * remaining database references.
 */
export async function cleanupRollbackTargets(
  dataDir: string,
  host: TenantDataHost,
  keep: number,
): Promise<{ removedRecords: number; removedVolumes: number }> {
  if (!Number.isSafeInteger(keep) || keep < 0)
    throw new MaintenanceError(
      'INVALID_INPUT',
      'The number of rollback targets to keep is invalid.',
    );
  const records = await readHistory(dataDir);
  const kept = keep ? records.slice(-keep) : [];
  const removed = records.slice(0, records.length - kept.length);
  const databases = (items: readonly SwitchRecord[]) =>
    items.flatMap((item) => (item.control ? [path.join(dataDir, item.control)] : []));
  const referenced = new Set<string>();
  const highest = new Map<string, number>();
  for (const database of [controlDatabasePath(dataDir), ...databases(kept)])
    for (const [tenantId, revision] of tenantRevisions(database))
      referenced.add(`${tenantId}:${revision}`);
  for (const database of [controlDatabasePath(dataDir), ...databases(records)])
    for (const [tenantId, revision] of tenantRevisions(database))
      highest.set(tenantId, Math.max(revision, highest.get(tenantId) ?? 0));
  let removedVolumes = 0;
  for (const [tenantId, top] of highest)
    for (let revision = 0; revision <= top; revision += 1) {
      if (referenced.has(`${tenantId}:${revision}`)) continue;
      await host.removeVolume(tenantId, revision);
      removedVolumes += 1;
    }
  await writeHistory(dataDir, kept);
  for (const record of removed)
    for (const name of [record.control, record.credentials])
      if (name) await rm(path.join(dataDir, name), { force: true });
  return { removedRecords: removed.length, removedVolumes };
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
