import { createHash } from 'node:crypto';
import { chmod, lstat, mkdir, open } from 'node:fs/promises';
import path from 'node:path';

import { isTenantUuid } from '@mibbeacon/control-plane';

export const TENANT_VOLUME_MOUNT_PATH = '/tenant' as const;
export const TENANT_VOLUME_APP_LABEL = 'io.mibbeacon.volume';
export const TENANT_VOLUME_APP_LABEL_VALUE = 'tenant';
export const TENANT_VOLUME_TENANT_LABEL = 'io.mibbeacon.tenant-id';

const TENANT_VOLUME_PREFIX = 'mibbeacon-tenant-';
const APPLIANCE_ID = /^[0-9a-f]{12}$/;
const TENANT_VOLUME_DIRECTORY_MODE = 0o700;
const TENANT_VOLUME_FILE_MODE = 0o600;
const TENANT_VOLUME_DIRECTORIES = ['cache', 'exports', 'tmp'] as const;
const TENANT_VOLUME_FILES = ['mibbeacon.db', 'credentials.json'] as const;

export interface TenantVolumeLabels {
  readonly [label: string]: string;
}

export interface TenantVolumeInfo {
  readonly name: string;
  readonly labels: TenantVolumeLabels;
}

export interface TenantVolumeMount {
  readonly type: 'volume';
  readonly source: string;
  readonly destination: typeof TENANT_VOLUME_MOUNT_PATH;
  readonly readOnly: false;
}

export interface TenantVolumeSpec {
  readonly name: string;
  readonly labels: TenantVolumeLabels;
  readonly mounts: readonly [TenantVolumeMount];
}

export interface TenantVolumeCreateRequest {
  readonly name: string;
  readonly labels: TenantVolumeLabels;
}

/** Minimal seam implemented later by the production WorkerLauncher. */
export interface TenantVolumeProvisioner {
  inspectVolume(name: string): Promise<unknown | null>;
  createVolume(request: TenantVolumeCreateRequest): Promise<unknown>;
}

export interface TenantVolumeLayout {
  readonly rootPath: string;
  readonly databasePath: string;
  readonly credentialsPath: string;
  readonly cachePath: string;
  readonly exportsPath: string;
  readonly tmpPath: string;
}

export class TenantVolumeError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
    this.name = 'TenantVolumeError';
  }
}

/** The UUID is represented only by its one-way volume-name derivation. */
export function deriveTenantVolumeName(
  tenantId: string,
  revision = 0,
  applianceId?: string,
): string {
  const normalizedTenantId = normalizeTenantId(tenantId);
  if (!Number.isSafeInteger(revision) || revision < 0)
    throw new TenantVolumeError('INVALID_REVISION', 'Tenant volume revision is invalid.');
  const digest = createHash('sha256').update(`tenant-volume:${normalizedTenantId}`, 'utf8').digest('hex');
  if (applianceId !== undefined && !APPLIANCE_ID.test(applianceId))
    throw new TenantVolumeError('INVALID_APPLIANCE', 'Appliance ID is invalid.');
  // The appliance keeps apart installations that share a daemon; volumes created before
  // it existed have no such part. A restore writes a new volume and keeps the previous one
  // as the rollback target.
  return `${TENANT_VOLUME_PREFIX}${digest.slice(0, 32)}${applianceId ? `-a${applianceId}` : ''}${
    revision ? `-r${revision}` : ''
  }`;
}

/** The appliance a volume name belongs to, or undefined for names from older releases. */
export function volumeApplianceId(name: string): string | undefined {
  return /-a([0-9a-f]{12})(?:-r[0-9]+)?$/.exec(name)?.[1];
}

/** True for the tenant's volume at any restore revision, and for no other name. */
export function isTenantVolumeName(tenantId: string, name: unknown): name is string {
  const base = deriveTenantVolumeName(tenantId);
  return (
    typeof name === 'string' &&
    name.startsWith(base) &&
    /^(?:-a[0-9a-f]{12})?(?:-r[1-9][0-9]{0,8})?$/.test(name.slice(base.length))
  );
}

export function createTenantVolumeSpec(tenantId: string): TenantVolumeSpec {
  const name = deriveTenantVolumeName(tenantId);
  return {
    name,
    labels: {
      [TENANT_VOLUME_APP_LABEL]: TENANT_VOLUME_APP_LABEL_VALUE,
      [TENANT_VOLUME_TENANT_LABEL]: normalizeTenantId(tenantId),
    },
    mounts: [{ type: 'volume', source: name, destination: TENANT_VOLUME_MOUNT_PATH, readOnly: false }],
  };
}

/** Ensures an existing volume is exactly this application's tenant volume. */
export function validateTenantVolume(tenantId: string, value: unknown): asserts value is TenantVolumeInfo {
  const spec = createTenantVolumeSpec(tenantId);
  if (!isRecord(value) || value.name !== spec.name || !isRecord(value.labels)) {
    throw new TenantVolumeError('VOLUME_MISMATCH', 'Tenant volume name or metadata does not match.');
  }
  if (value.labels[TENANT_VOLUME_APP_LABEL] !== TENANT_VOLUME_APP_LABEL_VALUE
    || value.labels[TENANT_VOLUME_TENANT_LABEL] !== spec.labels[TENANT_VOLUME_TENANT_LABEL]
    || Object.values(value.labels).some(label => typeof label !== 'string')) {
    throw new TenantVolumeError('VOLUME_LABEL_MISMATCH', 'Tenant volume has missing or mismatched immutable labels.');
  }
}

/** Provides the create/inspect boundary without embedding a Podman runtime. */
export async function ensureTenantVolume(
  provisioner: TenantVolumeProvisioner,
  tenantId: string,
): Promise<TenantVolumeInfo> {
  const spec = createTenantVolumeSpec(tenantId);
  const existing = await provisioner.inspectVolume(spec.name);
  if (existing !== null && existing !== undefined) {
    validateTenantVolume(tenantId, existing);
    return existing;
  }

  const created = await provisioner.createVolume({ name: spec.name, labels: spec.labels });
  validateTenantVolume(tenantId, created);
  return created;
}

/** Validates the only permitted source: an opaque managed volume name. */
export function validateTenantVolumeSource(source: unknown, tenantId: string): asserts source is string {
  const expected = deriveTenantVolumeName(tenantId);
  if (source !== expected || typeof source !== 'string' || source.includes('/') || source.includes('\\') || source.includes('..')) {
    throw new TenantVolumeError('HOST_BIND_REJECTED', 'Tenant workers may mount only their managed volume, never a host path.');
  }
}

/** Validates a complete worker mount list, including rejection of extra mounts. */
export function validateTenantVolumeMounts(tenantId: string, mounts: readonly unknown[]): asserts mounts is readonly [TenantVolumeMount] {
  if (!Array.isArray(mounts) || mounts.length !== 1) {
    throw new TenantVolumeError('EXTRA_MOUNT', 'A tenant worker must have exactly one volume mount.');
  }
  const mount = mounts[0];
  if (!isRecord(mount) || mount.type !== 'volume' || mount.destination !== TENANT_VOLUME_MOUNT_PATH || mount.readOnly !== false) {
    throw new TenantVolumeError('INVALID_MOUNT', 'Tenant worker mount must be one writable managed volume at /tenant.');
  }
  validateTenantVolumeSource(mount.source, tenantId);
}

/** Rejects traversal and non-absolute paths before touching the worker mount. */
export function validateTenantMountPath(mountPath: string): void {
  if (typeof mountPath !== 'string' || mountPath.length === 0 || mountPath.includes('\0') || !path.isAbsolute(mountPath) || path.normalize(mountPath) !== mountPath) {
    throw new TenantVolumeError('INVALID_MOUNT_PATH', 'Tenant volume mount path must be an absolute normalized path.');
  }
}

/**
 * Initializes only the tenant volume contents. The mount itself must already
 * exist; this helper never creates or accepts a host bind mount.
 */
export async function initializeTenantVolume(rootPath: string, tenantId?: string): Promise<TenantVolumeLayout> {
  validateTenantMountPath(rootPath);
  if (tenantId !== undefined) normalizeTenantId(tenantId);
  await assertExistingDirectory(rootPath, 'mount root');
  await assertNoSymlinkComponents(rootPath);
  await chmod(rootPath, TENANT_VOLUME_DIRECTORY_MODE);

  const directories = new Map<(typeof TENANT_VOLUME_DIRECTORIES)[number], string>();
  for (const directoryName of TENANT_VOLUME_DIRECTORIES) {
    const directoryPath = path.join(rootPath, directoryName);
    await ensureDirectory(directoryPath, directoryName);
    directories.set(directoryName, directoryPath);
  }

  const files = new Map<(typeof TENANT_VOLUME_FILES)[number], string>();
  for (const fileName of TENANT_VOLUME_FILES) {
    const filePath = path.join(rootPath, fileName);
    await ensureFile(filePath, fileName);
    files.set(fileName, filePath);
  }

  return {
    rootPath,
    databasePath: files.get('mibbeacon.db')!,
    credentialsPath: files.get('credentials.json')!,
    cachePath: directories.get('cache')!,
    exportsPath: directories.get('exports')!,
    tmpPath: directories.get('tmp')!,
  };
}

async function ensureDirectory(directoryPath: string, label: string): Promise<void> {
  try {
    await assertDirectory(directoryPath, label);
  } catch (error) {
    if (!(error instanceof TenantVolumeError) || error.code !== 'PATH_MISSING') throw error;
    await mkdir(directoryPath, { mode: TENANT_VOLUME_DIRECTORY_MODE });
    await assertDirectory(directoryPath, label);
  }
  await chmod(directoryPath, TENANT_VOLUME_DIRECTORY_MODE);
}

async function ensureFile(filePath: string, label: string): Promise<void> {
  try {
    await assertRegularFile(filePath, label);
  } catch (error) {
    if (!(error instanceof TenantVolumeError) || error.code !== 'PATH_MISSING') throw error;
    const handle = await open(filePath, 'wx', TENANT_VOLUME_FILE_MODE);
    await handle.close();
    await assertRegularFile(filePath, label);
  }
  await chmod(filePath, TENANT_VOLUME_FILE_MODE);
}

async function assertExistingDirectory(directoryPath: string, label: string): Promise<void> {
  await assertDirectory(directoryPath, label);
}

async function assertDirectory(directoryPath: string, label: string): Promise<void> {
  let stats;
  try {
    stats = await lstat(directoryPath);
  } catch (error: unknown) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') throw new TenantVolumeError('PATH_MISSING', `${label} is missing.`);
    throw error;
  }
  if (stats.isSymbolicLink()) throw new TenantVolumeError('SYMLINK_REJECTED', `${label} must not be a symlink.`);
  if (!stats.isDirectory()) throw new TenantVolumeError('INVALID_PATH', `${label} must be a directory.`);
}

async function assertRegularFile(filePath: string, label: string): Promise<void> {
  let stats;
  try {
    stats = await lstat(filePath);
  } catch (error: unknown) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') throw new TenantVolumeError('PATH_MISSING', `${label} is missing.`);
    throw error;
  }
  if (stats.isSymbolicLink()) throw new TenantVolumeError('SYMLINK_REJECTED', `${label} must not be a symlink.`);
  if (!stats.isFile()) throw new TenantVolumeError('INVALID_PATH', `${label} must be a regular file.`);
}

async function assertNoSymlinkComponents(targetPath: string): Promise<void> {
  const parsed = path.parse(targetPath);
  let current = parsed.root;
  for (const segment of targetPath.slice(parsed.root.length).split(path.sep).filter(Boolean)) {
    current = path.join(current, segment);
    const stats = await lstat(current);
    if (stats.isSymbolicLink()) throw new TenantVolumeError('SYMLINK_REJECTED', 'Tenant volume path components must not be symlinks.');
  }
}

function normalizeTenantId(tenantId: string): string {
  if (!isTenantUuid(tenantId)) throw new TenantVolumeError('INVALID_TENANT', 'Tenant ID must be a UUID.');
  return tenantId.toLowerCase();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
