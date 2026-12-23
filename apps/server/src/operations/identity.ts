/**
 * The identity of one appliance, kept in its data directory and never in a backup, so that
 * two appliances on one container daemon cannot name the same volume or container. Volumes
 * that existed before the identity keep their old names; they are recorded once, here.
 */
import { randomBytes } from 'node:crypto';
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';

import { MaintenanceError } from './errors';
import { controlDatabasePath, writeFileAtomic } from './installation';
import { readHistory, tenantRevisions } from './switch';

export interface ApplianceIdentity {
  readonly id: string;
  /** `<tenant-id>:<revision>` of every volume that is named without the appliance ID. */
  readonly legacyVolumes: ReadonlySet<string>;
}

const identityPath = (dataDir: string) => path.join(dataDir, 'appliance.json');

/** Must run while holding the installation lock. */
export async function loadApplianceIdentity(dataDir: string): Promise<ApplianceIdentity> {
  const text = await readFile(identityPath(dataDir), 'utf8').catch((error: unknown) => {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  });
  if (text !== null) return parse(text);
  const databases = [
    controlDatabasePath(dataDir),
    ...(await readHistory(dataDir)).flatMap((record) =>
      record.control ? [path.join(dataDir, record.control)] : [],
    ),
  ];
  const highest = new Map<string, number>();
  for (const database of databases)
    for (const [tenantId, revision] of tenantRevisions(database))
      highest.set(tenantId, Math.max(revision, highest.get(tenantId) ?? 0));
  const legacyVolumes = [...highest].flatMap(([tenantId, top]) =>
    Array.from({ length: top + 1 }, (_, revision) => `${tenantId}:${revision}`),
  );
  const stored = { id: randomBytes(6).toString('hex'), legacyVolumes };
  await mkdir(dataDir, { recursive: true });
  await writeFileAtomic(identityPath(dataDir), `${JSON.stringify(stored)}\n`);
  return { id: stored.id, legacyVolumes: new Set(legacyVolumes) };
}

function parse(text: string): ApplianceIdentity {
  try {
    const value = JSON.parse(text) as { id?: unknown; legacyVolumes?: unknown };
    if (
      typeof value.id === 'string' &&
      /^[0-9a-f]{12}$/.test(value.id) &&
      Array.isArray(value.legacyVolumes)
    )
      return { id: value.id, legacyVolumes: new Set(value.legacyVolumes.map(String)) };
  } catch {
    /* reported below */
  }
  // A new ID here would silently point every tenant at a new, empty volume.
  throw new MaintenanceError(
    'CORRUPT',
    'The appliance identity file appliance.json cannot be read. Restore it from a copy of the data directory.',
  );
}

/** The ID to put in the name of one volume; undefined keeps the name it already has. */
export const volumeScope = (
  identity: ApplianceIdentity,
  tenantId: string,
  revision: number,
): string | undefined =>
  identity.legacyVolumes.has(`${tenantId}:${revision}`) ? undefined : identity.id;
