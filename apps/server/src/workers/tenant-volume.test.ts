import { chmod, lstat, mkdtemp, symlink } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  TENANT_VOLUME_APP_LABEL,
  TENANT_VOLUME_APP_LABEL_VALUE,
  TENANT_VOLUME_MOUNT_PATH,
  TENANT_VOLUME_TENANT_LABEL,
  TenantVolumeError,
  createTenantVolumeSpec,
  deriveTenantVolumeName,
  ensureTenantVolume,
  initializeTenantVolume,
  validateTenantVolume,
  validateTenantVolumeMounts,
} from './tenant-volume';

const tenantId = '00000000-0000-4000-8000-000000000001';
const otherTenantId = '00000000-0000-4000-8000-000000000002';

describe('tenant volumes', () => {
  it('derives opaque names and requires immutable application and tenant labels', async () => {
    const spec = createTenantVolumeSpec(tenantId);
    expect(spec.name).toBe(deriveTenantVolumeName(tenantId));
    expect(spec.name).not.toContain(tenantId);
    expect(spec.labels).toEqual({
      [TENANT_VOLUME_APP_LABEL]: TENANT_VOLUME_APP_LABEL_VALUE,
      [TENANT_VOLUME_TENANT_LABEL]: tenantId,
    });
    expect(spec.mounts).toEqual([{ type: 'volume', source: spec.name, destination: TENANT_VOLUME_MOUNT_PATH, readOnly: false }]);
    validateTenantVolume(tenantId, { name: spec.name, labels: spec.labels });

    expect(() => validateTenantVolume(tenantId, { name: spec.name, labels: { [TENANT_VOLUME_APP_LABEL]: TENANT_VOLUME_APP_LABEL_VALUE } })).toThrowError(/label/i);
    expect(() => validateTenantVolume(tenantId, { name: spec.name, labels: { ...spec.labels, [TENANT_VOLUME_TENANT_LABEL]: otherTenantId } })).toThrowError(/label/i);
    expect(() => validateTenantVolume(tenantId, { name: 'other-volume', labels: spec.labels })).toThrowError(/match/i);

    const calls: string[] = [];
    const ensured = await ensureTenantVolume({
      async inspectVolume(name) { calls.push(`inspect:${name}`); return null; },
      async createVolume(request) { calls.push(`create:${request.name}`); return { name: request.name, labels: request.labels }; },
    }, tenantId);
    expect(ensured.name).toBe(spec.name);
    expect(calls).toHaveLength(2);
  });

  it('rejects host binds, sibling volumes, and extra mounts', () => {
    const spec = createTenantVolumeSpec(tenantId);
    validateTenantVolumeMounts(tenantId, spec.mounts);
    expect(() => validateTenantVolumeMounts(tenantId, [{ ...spec.mounts[0], source: '/host/data' }])).toThrowError(/host/i);
    expect(() => validateTenantVolumeMounts(tenantId, [{ ...spec.mounts[0], source: deriveTenantVolumeName(otherTenantId) }])).toThrowError(/host|managed volume/i);
    expect(() => validateTenantVolumeMounts(tenantId, [...spec.mounts, { ...spec.mounts[0] }])).toThrowError(TenantVolumeError);
    expect(() => validateTenantVolumeMounts(tenantId, [{ ...spec.mounts[0], type: 'bind' }])).toThrowError(/mount/i);
    expect(() => validateTenantVolumeMounts(tenantId, [{ ...spec.mounts[0], readOnly: true }])).toThrowError(/writable/i);
  });

  it('initializes a mounted volume with restrictive modes and rejects symlinks', async () => {
    const rootPath = await mkdtemp(path.join(os.tmpdir(), 'mibbeacon-tenant-'));
    await chmod(rootPath, 0o777);
    const layout = await initializeTenantVolume(rootPath, tenantId);

    expect((await lstat(rootPath)).mode & 0o777).toBe(0o700);
    for (const directoryPath of [layout.cachePath, layout.exportsPath, layout.tmpPath]) {
      expect((await lstat(directoryPath)).mode & 0o777).toBe(0o700);
    }
    for (const filePath of [layout.databasePath, layout.credentialsPath]) {
      expect((await lstat(filePath)).mode & 0o777).toBe(0o600);
    }

    const symlinkRoot = await mkdtemp(path.join(os.tmpdir(), 'mibbeacon-tenant-link-'));
    await symlink(rootPath, path.join(symlinkRoot, 'real-root'));
    await expect(initializeTenantVolume(path.join(symlinkRoot, 'real-root'))).rejects.toThrowError(/symlink/i);
  });
});
