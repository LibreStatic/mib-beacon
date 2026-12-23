import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { ControlPlaneStore } from '@mibbeacon/control-plane';
import { afterEach, describe, expect, it } from 'vitest';

import { deriveTenantVolumeName, isTenantVolumeName } from '../workers/tenant-volume';
import { loadApplianceIdentity, volumeScope } from './identity';
import { writeVolumeRevision } from './installation';

const directories: string[] = [];
afterEach(async () => {
  for (const directory of directories.splice(0))
    await rm(directory, { recursive: true, force: true });
});
async function temporary() {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'mib-identity-'));
  directories.push(directory);
  return directory;
}

describe('the appliance identity', () => {
  it('gives two new appliances different volume names for the same tenant', async () => {
    const first = await loadApplianceIdentity(await temporary());
    const second = await loadApplianceIdentity(await temporary());
    const tenant = '123e4567-e89b-42d3-a456-426614174000';
    const name = (identity: typeof first) =>
      deriveTenantVolumeName(tenant, 1, volumeScope(identity, tenant, 1));
    expect(name(first)).not.toBe(name(second));
    expect(isTenantVolumeName(tenant, name(first))).toBe(true);
  });

  it('keeps the names of the volumes an existing installation already has', async () => {
    const dataDir = await temporary();
    const database = path.join(dataDir, 'control.db');
    const store = new ControlPlaneStore(database);
    const tenant = store.createTenant({ slug: 'alpha', name: 'Alpha' }).id;
    store.close();
    writeVolumeRevision(database, tenant, 2);
    const identity = await loadApplianceIdentity(dataDir);
    for (const revision of [0, 1, 2])
      expect(
        deriveTenantVolumeName(tenant, revision, volumeScope(identity, tenant, revision)),
      ).toBe(deriveTenantVolumeName(tenant, revision));
    expect(volumeScope(identity, tenant, 3)).toBe(identity.id);
    // Adoption happens once: a later start reads the same answer.
    writeVolumeRevision(database, tenant, 7);
    const again = await loadApplianceIdentity(dataDir);
    expect(again.id).toBe(identity.id);
    expect(volumeScope(again, tenant, 7)).toBe(identity.id);
  });

  it('refuses to invent a new identity over a damaged one', async () => {
    const dataDir = await temporary();
    await loadApplianceIdentity(dataDir);
    await writeFile(path.join(dataDir, 'appliance.json'), '{');
    await expect(loadApplianceIdentity(dataDir)).rejects.toMatchObject({ code: 'CORRUPT' });
    expect(await readFile(path.join(dataDir, 'appliance.json'), 'utf8')).toBe('{');
  });
});
