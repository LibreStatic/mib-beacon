/**
 * The identity of one appliance, kept in its data directory and never in a backup, so that
 * two appliances on one container daemon cannot name the same volume or container. The
 * control database keeps a second copy, together with the names of the tenant volumes
 * (volumes.ts); appliance.json lost or not matching it stops the appliance.
 */
import { randomBytes } from 'node:crypto';
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';

import { MaintenanceError } from './errors';
import { controlDatabasePath, writeFileAtomic } from './installation';
import { readHistory, tenantRevisions } from './switch';
import { recordedAppliance } from './volumes';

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
  const databases = [
    controlDatabasePath(dataDir),
    ...(await readHistory(dataDir)).flatMap((record) =>
      record.control ? [path.join(dataDir, record.control)] : [],
    ),
  ];
  if (text !== null) {
    const identity = parse(text);
    // Only the live database: an older copy may have been brought from elsewhere and replaced.
    const recorded = recordedAppliance(controlDatabasePath(dataDir));
    if (recorded !== null && recorded !== identity.id)
      throw new MaintenanceError(
        'CORRUPT',
        `appliance.json says this is appliance ${identity.id}, but control.db belongs to appliance ${recorded}. Put back the appliance.json that belongs to this data directory.`,
      );
    return identity;
  }
  const recorded = databases.map(recordedAppliance).find((id) => id !== null);
  // A new ID here would silently point every tenant at a new, empty volume.
  if (recorded)
    throw new MaintenanceError(
      'CORRUPT',
      `appliance.json is missing, but this data directory belongs to appliance ${recorded}. Put the file back, or recreate it with the content {"id":"${recorded}","legacyVolumes":[]}.`,
    );
  // Only the revisions that are referenced: any other volume may belong to somebody else.
  const legacyVolumes = [
    ...new Set(
      databases.flatMap((database) =>
        [...tenantRevisions(database)].map(([tenantId, revision]) => `${tenantId}:${revision}`),
      ),
    ),
  ];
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
