/**
 * Facts about one data directory: who may operate on it, which release last migrated it,
 * and which volume revision each tenant currently uses.
 */
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, open, rename } from 'node:fs/promises';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import {
  CONTROL_PLANE_SCHEMA_VERSION,
  decryptTenantKeyEnvelope,
  type ControlPlaneStore,
} from '@mibbeacon/control-plane';

import serverPackage from '../../package.json';
import { TENANT_ENGINE_SCHEMA_VERSION } from '../workers/worker-checkpoint';
import { MaintenanceError } from './errors';

export const APP_VERSION: string = serverPackage.version;

export const controlDatabasePath = (dataDir: string) => path.join(dataDir, 'control.db');
export const credentialsPath = (dataDir: string) => path.join(dataDir, 'credentials.json');
export const maintenanceDirectory = (dataDir: string) => path.join(dataDir, 'maintenance');
const stampPath = (dataDir: string) => path.join(dataDir, 'installation.json');

export interface InstallationStamp {
  readonly appVersion: string;
  readonly controlSchema: number;
  readonly engineSchema: number;
}

export const CURRENT_STAMP: InstallationStamp = {
  appVersion: APP_VERSION,
  controlSchema: CONTROL_PLANE_SCHEMA_VERSION,
  engineSchema: TENANT_ENGINE_SCHEMA_VERSION,
};

/**
 * Held by the running server and by every offline command, so a restore can never run
 * against a live appliance. The lock is released by the kernel if the process dies.
 */
export async function acquireInstallationLock(dataDir: string): Promise<() => void> {
  await mkdir(dataDir, { recursive: true });
  const db = new DatabaseSync(path.join(dataDir, 'installation.lock'));
  try {
    db.exec('PRAGMA locking_mode = EXCLUSIVE; BEGIN EXCLUSIVE;');
  } catch {
    db.close();
    throw new MaintenanceError(
      'LOCKED',
      'Another MIB Beacon process is using this data directory. Stop the server first.',
    );
  }
  return () => db.close();
}

export function readControlSchema(databasePath: string): number {
  if (!existsSync(databasePath)) return 0;
  const db = new DatabaseSync(databasePath);
  try {
    const table = db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'control_schema_migrations'",
      )
      .get();
    if (!table) return 0;
    const row = db.prepare('SELECT MAX(id) AS id FROM control_schema_migrations').get() as {
      id?: number;
    };
    return Number(row.id ?? 0);
  } finally {
    db.close();
  }
}

export function readStamp(dataDir: string): InstallationStamp | null {
  try {
    const value = JSON.parse(readFileSync(stampPath(dataDir), 'utf8')) as InstallationStamp;
    return Number.isSafeInteger(value.controlSchema) && Number.isSafeInteger(value.engineSchema)
      ? value
      : null;
  } catch {
    return null;
  }
}

export async function writeStamp(
  dataDir: string,
  stamp: InstallationStamp = CURRENT_STAMP,
): Promise<void> {
  await writeFileAtomic(stampPath(dataDir), `${JSON.stringify(stamp)}\n`);
}

export type InstallationState = 'fresh' | 'current' | 'upgrade-required' | 'newer';

export function inspectInstallation(dataDir: string): InstallationState {
  const controlSchema = readControlSchema(controlDatabasePath(dataDir));
  const stamp = readStamp(dataDir);
  if (
    controlSchema > CURRENT_STAMP.controlSchema ||
    (stamp && stamp.engineSchema > CURRENT_STAMP.engineSchema)
  )
    return 'newer';
  if (!controlSchema) return 'fresh';
  if (
    controlSchema < CURRENT_STAMP.controlSchema ||
    (stamp && stamp.engineSchema < CURRENT_STAMP.engineSchema)
  )
    return 'upgrade-required';
  return 'current';
}

/** Server start: never open a newer database, and never migrate without a verified backup. */
export function assertStartableInstallation(
  dataDir: string,
  allowUnverifiedMigration: boolean,
): void {
  const state = inspectInstallation(dataDir);
  if (state === 'newer')
    throw new MaintenanceError(
      'UNSUPPORTED',
      'This data directory was written by a newer release. Run that release, or restore the pre-upgrade backup.',
    );
  if (state === 'upgrade-required' && !allowUnverifiedMigration)
    throw new MaintenanceError(
      'UNSUPPORTED',
      'This data directory needs an upgrade. Stop the server and run "node dist/cli.cjs upgrade" (see docs/APPLIANCE-OPERATIONS.md).',
    );
}

// --- tenant volume revisions, stored in the control database so one rename switches them ---

const REVISION_TABLE = `CREATE TABLE IF NOT EXISTS tenant_volume_revisions (
  tenant_id TEXT PRIMARY KEY,
  revision INTEGER NOT NULL CHECK (revision >= 0)
)`;

export function readVolumeRevisions(databasePath: string): Map<string, number> {
  if (!existsSync(databasePath)) return new Map();
  const db = new DatabaseSync(databasePath);
  try {
    const table = db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'tenant_volume_revisions'",
      )
      .get();
    if (!table) return new Map();
    const rows = db
      .prepare('SELECT tenant_id, revision FROM tenant_volume_revisions')
      .all() as unknown as { tenant_id: string; revision: number }[];
    return new Map(rows.map((row) => [row.tenant_id, Number(row.revision)]));
  } finally {
    db.close();
  }
}

export function writeVolumeRevision(
  databasePath: string,
  tenantId: string,
  revision: number,
): void {
  const db = new DatabaseSync(databasePath);
  try {
    db.exec('PRAGMA busy_timeout = 5000;');
    db.exec(REVISION_TABLE);
    db.prepare(
      `INSERT INTO tenant_volume_revisions (tenant_id, revision) VALUES (?, ?)
       ON CONFLICT(tenant_id) DO UPDATE SET revision = excluded.revision`,
    ).run(tenantId, revision);
  } finally {
    db.close();
  }
}

export function volumeRevision(dataDir: string, tenantId: string): number {
  return readVolumeRevisions(controlDatabasePath(dataDir)).get(tenantId) ?? 0;
}

/** Holds control-plane writes while a backup takes its consistency point. */
export class MaintenanceGate {
  private holders = 0;

  get active(): boolean {
    return this.holders > 0;
  }

  /** True for API writes; sign-in and sign-out stay available. */
  blocks(method: string | undefined, url: string | undefined): boolean {
    if (!this.active || method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return false;
    const pathname = (url ?? '').split('?')[0]!;
    return pathname.startsWith('/api/v1/') && !pathname.startsWith('/api/v1/auth/');
  }

  async hold<T>(operation: () => Promise<T>): Promise<T> {
    this.holders += 1;
    try {
      return await operation();
    } finally {
      this.holders -= 1;
    }
  }
}

export async function syncDirectory(directory: string): Promise<void> {
  const handle = await open(directory, 'r');
  try {
    await handle.sync();
  } finally {
    await handle.close();
  }
}

export async function writeFileAtomic(filePath: string, contents: string): Promise<void> {
  const temporary = `${filePath}.${process.pid}.tmp`;
  const handle = await open(temporary, 'w', 0o600);
  try {
    await handle.writeFile(contents);
    await handle.sync();
  } finally {
    await handle.close();
  }
  await rename(temporary, filePath);
  await syncDirectory(path.dirname(filePath));
}

/** Refuses a master key that cannot unwrap the stored tenant keys. */
export function assertMasterKeyOpensTenants(store: ControlPlaneStore, masterKey: Buffer): void {
  for (const tenant of store.listTenants()) {
    const envelope = store.getTenantKeyEnvelope(tenant.id);
    if (!envelope) continue;
    try {
      decryptTenantKeyEnvelope(tenant.id, envelope.encryptedKey, masterKey).fill(0);
    } catch {
      throw new MaintenanceError(
        'WRONG_KEY',
        'The configured master key cannot open the tenant keys of this data directory. After rotating or replacing the key file, recreate the container.',
      );
    }
  }
}
