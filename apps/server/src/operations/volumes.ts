/**
 * Which volume holds each tenant's data, recorded in the control database so that a switch,
 * a rollback and a backup carry the answer together with the data it describes. A row
 * means "this volume exists and is ours": it is never created again in silence, and only a
 * volume that some database of this data directory records may be deleted.
 *
 * The scope of a row is the appliance ID in the volume name, or '' for a name without one.
 * The same database also remembers the appliance, as a second copy of appliance.json.
 */
import { existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

import { readControlSchema, readVolumeRevisions } from './installation';

/** The control schema of the first release that records volume names. */
const FIRST_RECORDING_SCHEMA = 7;
/** The first whose volume names may carry an appliance ID. */
const FIRST_SCOPED_SCHEMA = 6;

export interface VolumeRef {
  readonly tenantId: string;
  readonly revision: number;
  readonly scope: string;
}

/** The marker of the in-process runtime, whose directories no other appliance shares. */
export const LOCAL_APPLIANCE = 'local';

export interface VolumeOwner {
  /** The scope of volumes that this appliance creates. */
  readonly ownScope: string;
  readonly applianceId: string;
  /** `<tenant-id>:<revision>` of the volumes without an ID, from appliance.json. */
  readonly legacyVolumes: ReadonlySet<string>;
}

const TABLES = `
  CREATE TABLE IF NOT EXISTS tenant_volumes (
    tenant_id TEXT NOT NULL,
    revision INTEGER NOT NULL CHECK (revision >= 0),
    scope TEXT NOT NULL,
    PRIMARY KEY (tenant_id, revision)
  );
  CREATE TABLE IF NOT EXISTS appliance_marker (appliance_id TEXT NOT NULL);
`;

function withDatabase<T>(databasePath: string, use: (db: DatabaseSync) => T): T {
  const db = new DatabaseSync(databasePath);
  try {
    db.exec('PRAGMA busy_timeout = 5000;');
    return use(db);
  } finally {
    db.close();
  }
}

const hasTable = (db: DatabaseSync, name: string) =>
  Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name));

const readMarker = (db: DatabaseSync): string | null =>
  hasTable(db, 'appliance_marker')
    ? ((db.prepare('SELECT appliance_id AS id FROM appliance_marker').get() as { id?: string })
        ?.id ?? null)
    : null;

function mark(db: DatabaseSync, applianceId: string): void {
  db.exec('DELETE FROM appliance_marker;');
  db.prepare('INSERT INTO appliance_marker (appliance_id) VALUES (?)').run(applianceId);
}

/**
 * The appliance a database belongs to. A release older than the records does not maintain
 * the marker, so in its databases whatever is there is not evidence.
 */
export function recordedAppliance(databasePath: string): string | null {
  if (!existsSync(databasePath) || readControlSchema(databasePath) < FIRST_RECORDING_SCHEMA)
    return null;
  const marker = withDatabase(databasePath, readMarker);
  return marker === LOCAL_APPLIANCE ? null : marker;
}

export function recordedScope(
  databasePath: string,
  tenantId: string,
  revision: number,
): string | undefined {
  if (!existsSync(databasePath)) return undefined;
  return withDatabase(databasePath, (db) => {
    if (!hasTable(db, 'tenant_volumes')) return undefined;
    const row = db
      .prepare('SELECT scope FROM tenant_volumes WHERE tenant_id = ? AND revision = ?')
      .get(tenantId, revision) as { scope: string } | undefined;
    return row?.scope;
  });
}

export function recordVolume(databasePath: string, volume: VolumeRef): void {
  withDatabase(databasePath, (db) => {
    db.exec(TABLES);
    insert(db, volume);
  });
}

function insert(db: DatabaseSync, { tenantId, revision, scope }: VolumeRef): void {
  db.prepare(
    `INSERT INTO tenant_volumes (tenant_id, revision, scope) VALUES (?, ?, ?)
     ON CONFLICT (tenant_id, revision) DO UPDATE SET scope = excluded.scope`,
  ).run(tenantId, revision, scope);
}

/**
 * Rows brought by a backup of another appliance, restored with a release that keeps no
 * records, prove nothing about what this appliance owns.
 */
function foreignRecords(db: DatabaseSync, databasePath: string, owner: VolumeOwner): boolean {
  const marker = readMarker(db);
  return (
    readControlSchema(databasePath) < FIRST_RECORDING_SCHEMA &&
    marker !== null &&
    marker !== owner.applianceId
  );
}

function recordedVolumes(db: DatabaseSync): VolumeRef[] {
  if (!hasTable(db, 'tenant_volumes')) return [];
  return (
    db.prepare('SELECT tenant_id, revision, scope FROM tenant_volumes').all() as {
      tenant_id: string;
      revision: number;
      scope: string;
    }[]
  ).map((row) => ({ tenantId: row.tenant_id, revision: Number(row.revision), scope: row.scope }));
}

/**
 * The volumes that hold data according to a database that has not recorded them: every
 * tenant that ever ran, or was restored. A release without records may have added or
 * restored tenants since a newer release last saw the database, so it is read again then.
 */
function unrecorded(db: DatabaseSync, databasePath: string, owner: VolumeOwner): VolumeRef[] {
  const schema = readControlSchema(databasePath);
  if (schema >= FIRST_RECORDING_SCHEMA && readMarker(db) !== null) return [];
  if (!hasTable(db, 'tenants')) return [];
  const revisions = readVolumeRevisions(databasePath);
  const ran = new Set(
    hasTable(db, 'worker_lifecycle_states')
      ? (
          db
            .prepare('SELECT tenant_id FROM worker_lifecycle_states WHERE generation > 0')
            .all() as { tenant_id: string }[]
        ).map((row) => row.tenant_id)
      : [],
  );
  // A release without appliance IDs names every volume without one, whatever was recorded.
  const recorded = new Set(
    schema < FIRST_SCOPED_SCHEMA || foreignRecords(db, databasePath, owner)
      ? []
      : recordedVolumes(db).map((row) => `${row.tenantId}:${row.revision}`),
  );
  return (db.prepare('SELECT id FROM tenants').all() as { id: string }[]).flatMap(({ id }) => {
    const revision = revisions.get(id) ?? 0;
    const key = `${id}:${revision}`;
    if ((!revision && !ran.has(id)) || recorded.has(key)) return [];
    const unscoped = schema < FIRST_SCOPED_SCHEMA || owner.legacyVolumes.has(key);
    return [{ tenantId: id, revision, scope: unscoped ? '' : owner.ownScope }];
  });
}

/** Records, once, what a database from an earlier release holds. Run before any worker. */
export function adoptTenantVolumes(databasePath: string, owner: VolumeOwner): void {
  if (!existsSync(databasePath)) return;
  withDatabase(databasePath, (db) => {
    const found = unrecorded(db, databasePath, owner);
    db.exec(TABLES);
    db.exec('BEGIN IMMEDIATE');
    if (foreignRecords(db, databasePath, owner)) db.exec('DELETE FROM tenant_volumes;');
    for (const volume of found) insert(db, volume);
    mark(db, owner.applianceId);
    db.exec('COMMIT');
  });
}

/** A restored control database names volumes of the appliance it came from; none are ours. */
export function forgetTenantVolumes(databasePath: string, applianceId: string): void {
  withDatabase(databasePath, (db) => {
    db.exec(TABLES);
    db.exec('DELETE FROM tenant_volumes;');
    mark(db, applianceId);
  });
}

/** Every volume that a database records or, for an older one, implies. Read only. */
export function volumesOfDatabase(databasePath: string, owner: VolumeOwner): VolumeRef[] {
  if (!existsSync(databasePath)) return [];
  return withDatabase(databasePath, (db) => {
    const recorded = foreignRecords(db, databasePath, owner) ? [] : recordedVolumes(db);
    return [...recorded, ...unrecorded(db, databasePath, owner)];
  });
}
