import { WORKER_PROTOCOL_VERSION } from './protocol';
import type { WorkerHealthMessage, WorkerReadyMessage } from './protocol';

export type WorkerEnvironment = 'development' | 'production';

export type WorkerLifecycleState =
  | 'stopped'
  | 'starting'
  | 'ready'
  | 'draining'
  | 'failed'
  | 'backoff'
  | 'quarantined';

export type WorkerHealthState = WorkerHealthMessage['state'];

export interface WorkerMount {
  /** A runtime-managed volume/socket name. Host paths are never accepted. */
  source?: string;
  /** Absolute path inside the worker. */
  target?: string;
  /** Compatibility with callers that make the host bind explicit. */
  hostPath?: string;
  /** Compatibility with callers that call the container path this name. */
  containerPath?: string;
  /** Only tenant-volume and ipc are safe kinds. */
  kind?: string;
  readOnly?: boolean;
}

export interface WorkerLaunchSpec {
  tenantId: string;
  image: string;
  imageDigest?: string;
  environment?: WorkerEnvironment;
  /** The legacy boolean is accepted only as an explicit production marker. */
  production?: boolean;
  mounts?: readonly WorkerMount[];
  /** These fields are intentionally represented so unsafe requests fail closed. */
  hostMounts?: readonly WorkerMount[];
  controlMount?: WorkerMount | string | null;
  controlMounts?: readonly WorkerMount[];
  runtimeMount?: WorkerMount | string | null;
  runtimeMounts?: readonly WorkerMount[];
  controlVolume?: string | null;
  runtimeSocket?: string | null;
}

export interface NormalizedWorkerLaunchSpec extends WorkerLaunchSpec {
  environment: WorkerEnvironment;
  mounts: readonly WorkerMount[];
}

export interface WorkerLaunchContext {
  protocolVersion: WorkerReadyMessage['protocolVersion'];
  tenantId: WorkerReadyMessage['tenantId'];
  generation: WorkerReadyMessage['generation'];
}

export interface WorkerHandle {
  id: string;
  tenantId: string;
  generation: number;
  /** Optional until the real Docker/OCI child-process integration is added. */
  drain?: (deadlineAt: number) => Promise<void>;
  /** Optional until the real Docker/OCI child-process integration is added. */
  stop?: (reason: string) => Promise<void>;
  /** Resolves when the worker exits for any reason; never rejects. */
  exited?: Promise<string>;
}

/**
 * The supervisor seam deliberately contains no Docker/OCI or child-process
 * code. A production launcher implements this interface against a dedicated
 * rootless runtime; the in-memory supervisor is still useful for tests.
 */
export interface WorkerLauncher {
  launch(spec: NormalizedWorkerLaunchSpec, context: WorkerLaunchContext): Promise<WorkerHandle>;
  drain?(handle: WorkerHandle, deadlineAt: number): Promise<void>;
  stop?(handle: WorkerHandle, reason: string): Promise<void>;
}

export type WorkerLaunchSpecErrorCode =
  | 'INVALID_SPEC'
  | 'INVALID_TENANT'
  | 'INVALID_IMAGE'
  | 'IMAGE_DIGEST_REQUIRED'
  | 'INVALID_IMAGE_DIGEST'
  | 'UNSAFE_MOUNT'
  | 'TENANT_VOLUME_MISMATCH';

export class WorkerLaunchSpecError extends Error {
  constructor(readonly code: WorkerLaunchSpecErrorCode, message: string) {
    super(message);
    this.name = 'WorkerLaunchSpecError';
  }
}

export function validateWorkerLaunchSpec(value: unknown): asserts value is WorkerLaunchSpec {
  if (!isRecord(value)) fail('INVALID_SPEC', 'Worker launch spec must be an object.');
  if (!isTenantId(value.tenantId)) fail('INVALID_TENANT', 'Worker launch spec requires a valid tenant UUID.');
  if (typeof value.image !== 'string' || value.image.trim() === '') fail('INVALID_IMAGE', 'Worker launch spec requires a worker image.');

  const environment = value.environment ?? (value.production === false ? 'development' : 'production');
  if (environment !== 'development' && environment !== 'production') fail('INVALID_SPEC', 'Worker environment must be development or production.');
  if (value.production === true && environment !== 'production') fail('INVALID_SPEC', 'Production launch cannot use a development environment.');

  const embeddedDigest = extractImageDigest(value.image);
  if (value.imageDigest !== undefined && !isImageDigest(value.imageDigest)) fail('INVALID_IMAGE_DIGEST', 'Worker image digest must be a sha256 digest.');
  if (embeddedDigest && value.imageDigest && embeddedDigest !== value.imageDigest) fail('INVALID_IMAGE_DIGEST', 'Worker image digest does not match the pinned image.');
  if (environment === 'production' && !value.imageDigest && !embeddedDigest) {
    fail('IMAGE_DIGEST_REQUIRED', 'Production worker launches require a pinned worker image digest.');
  }

  for (const key of ['hostMounts', 'controlMounts', 'runtimeMounts'] as const) {
    const mounts = value[key];
    if (mounts !== undefined && (!Array.isArray(mounts) || mounts.length > 0)) {
      fail('UNSAFE_MOUNT', `${key} are not permitted for tenant workers.`);
    }
  }
  if (value.controlMount !== undefined && value.controlMount !== null) fail('UNSAFE_MOUNT', 'Control-volume mounts are not permitted for tenant workers.');
  if (value.runtimeMount !== undefined && value.runtimeMount !== null) fail('UNSAFE_MOUNT', 'Runtime-socket mounts are not permitted for tenant workers.');
  if (value.controlVolume) fail('UNSAFE_MOUNT', 'Control-volume access is not permitted for tenant workers.');
  if (value.runtimeSocket) fail('UNSAFE_MOUNT', 'Runtime-socket access is not permitted for tenant workers.');

  if (!Array.isArray(value.mounts) || value.mounts.length !== 1) {
    fail('UNSAFE_MOUNT', 'A tenant worker must have exactly one managed volume mount.');
  }
  for (const [index, mount] of value.mounts.entries()) validateMount(mount, value.tenantId, index);
}

export function normalizeWorkerLaunchSpec(value: unknown): NormalizedWorkerLaunchSpec {
  validateWorkerLaunchSpec(value);
  return {
    ...value,
    environment: value.environment ?? (value.production === false ? 'development' : 'production'),
    mounts: [...(value.mounts ?? [])].map((mount) => ({ ...mount })),
  };
}

/** Short alias for callers that use the plan's "launch spec" terminology. */
export const validateLaunchSpec = validateWorkerLaunchSpec;

export const WORKER_PROTOCOL_VERSION_FOR_LAUNCH = WORKER_PROTOCOL_VERSION;

const TENANT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const IMAGE_DIGEST = /^sha256:[0-9a-f]{64}$/i;
const UNSAFE_TOKEN = /(^|[/:\\._-])(host|control|runtime|podman|docker|containerd)(?=$|[/:\\._-])/i;
const UNSAFE_RUNTIME_PATH = /(?:^|[\\/])(?:var[\\/]run|run[\\/]podman|run[\\/]docker|docker\.sock|containerd)/i;
const ANY_UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/i;

function validateMount(value: unknown, tenantId: string, index: number): void {
  if (!isRecord(value)) fail('UNSAFE_MOUNT', `Worker mount ${index} must be an object.`);
  const source = value.source ?? value.hostPath;
  const target = value.target ?? value.containerPath;
  if (value.hostPath !== undefined) fail('UNSAFE_MOUNT', `Worker mount ${index} uses a host path.`);
  if (typeof source !== 'string' || source.trim() === '' || typeof target !== 'string' || target.trim() === '') {
    fail('UNSAFE_MOUNT', `Worker mount ${index} requires source and target.`);
  }
  if (typeof value.kind === 'string' && value.kind !== 'tenant-volume' && value.kind !== 'ipc') {
    fail('UNSAFE_MOUNT', `Worker mount ${index} has an unsafe mount kind.`);
  }
  if (value.kind !== 'tenant-volume') fail('UNSAFE_MOUNT', `Worker mount ${index} must be the managed tenant volume.`);
  if (value.readOnly !== undefined && typeof value.readOnly !== 'boolean') fail('UNSAFE_MOUNT', `Worker mount ${index} read-only flag is invalid.`);

  const sourceText = source.toLowerCase();
  const targetText = target.toLowerCase();
  if (source.startsWith('/') || /^[a-z]:[\\/]/i.test(source) || source.includes('\\') || source.split('/').includes('..')) {
    fail('UNSAFE_MOUNT', `Worker mount ${index} attempts a host filesystem bind.`);
  }
  if (!target.startsWith('/') || target.includes('\0') || target.split('/').includes('..')) fail('UNSAFE_MOUNT', `Worker mount ${index} has an unsafe target path.`);
  if (UNSAFE_TOKEN.test(sourceText) || UNSAFE_TOKEN.test(targetText) || UNSAFE_RUNTIME_PATH.test(sourceText) || UNSAFE_RUNTIME_PATH.test(targetText)) {
    fail('UNSAFE_MOUNT', `Worker mount ${index} targets host, control, or runtime data.`);
  }

  const referencedTenant = source.match(ANY_UUID)?.[0];
  if (referencedTenant && referencedTenant.toLowerCase() !== tenantId.toLowerCase()) {
    fail('TENANT_VOLUME_MISMATCH', `Worker mount ${index} references another tenant volume.`);
  }
}

function extractImageDigest(image: string): string | undefined {
  const match = image.match(/@(sha256:[0-9a-f]{64})$/i);
  return match?.[1];
}

function isImageDigest(value: unknown): value is string { return typeof value === 'string' && IMAGE_DIGEST.test(value); }
function isTenantId(value: unknown): value is string { return typeof value === 'string' && TENANT_ID.test(value); }
function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value); }
function fail(code: WorkerLaunchSpecErrorCode, message: string): never { throw new WorkerLaunchSpecError(code, message); }
