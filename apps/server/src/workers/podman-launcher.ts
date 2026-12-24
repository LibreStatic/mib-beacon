import { deriveTenantVolumeName } from './tenant-volume';
import {
  normalizeWorkerLaunchSpec,
  type NormalizedWorkerLaunchSpec,
  type WorkerHandle,
  type WorkerLaunchContext,
  type WorkerLauncher,
} from './worker-launcher';

export interface PodmanLauncherOptions {
  readonly workerImage: string;
  readonly runtimeSocket: string;
  readonly network: string;
  readonly memoryLimit?: string;
  readonly cpuLimit?: string;
  readonly pidsLimit?: number;
  readonly execute?: (plan: PodmanLaunchPlan) => Promise<WorkerHandle>;
}

export interface PodmanLaunchPlan {
  readonly runtimeSocket: string;
  readonly argv: readonly string[];
  readonly security: {
    readonly rootless: true;
    readonly user: '10001:10001';
    readonly readOnlyRoot: true;
    readonly capDrop: 'ALL';
    readonly noNewPrivileges: true;
    readonly pidsLimit: number;
    readonly memoryLimit: string;
    readonly cpuLimit: string;
  };
}

export class PodmanLauncherError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
    this.name = 'PodmanLauncherError';
  }
}

export class PodmanWorkerLauncher implements WorkerLauncher {
  constructor(private readonly options: PodmanLauncherOptions) {
    if (!isDedicatedSocket(options.runtimeSocket)) throw new PodmanLauncherError('RUNTIME_SOCKET', 'Podman launcher requires a dedicated absolute rootless runtime socket.');
    if (!options.network || options.network.includes('/')) throw new PodmanLauncherError('NETWORK', 'Podman worker network must be an opaque managed name.');
  }

  async launch(specValue: NormalizedWorkerLaunchSpec, context: WorkerLaunchContext): Promise<WorkerHandle> {
    const plan = buildPodmanLaunchPlan(specValue, context, this.options);
    if (!this.options.execute) throw new PodmanLauncherError('NOT_CONFIGURED', 'Podman execution is not configured for this environment.');
    return this.options.execute(plan);
  }
}

export function buildPodmanLaunchPlan(
  specValue: NormalizedWorkerLaunchSpec,
  context: WorkerLaunchContext,
  options: PodmanLauncherOptions,
): PodmanLaunchPlan {
  const spec = normalizeWorkerLaunchSpec(specValue);
  if (spec.tenantId !== context.tenantId) throw new PodmanLauncherError('TENANT_MISMATCH', 'Podman launch context does not match the tenant spec.');
  if (spec.environment !== 'production' || !spec.imageDigest) throw new PodmanLauncherError('IMAGE_DIGEST_REQUIRED', 'Production Podman workers require an explicit image digest.');
  const expectedVolume = deriveTenantVolumeName(spec.tenantId);
  if (spec.mounts.length !== 1 || spec.mounts[0]?.kind !== 'tenant-volume' || spec.mounts[0].source !== expectedVolume || spec.mounts[0].target !== '/tenant') {
    throw new PodmanLauncherError('TENANT_VOLUME_MISMATCH', 'Podman workers may mount only the matching managed tenant volume at /tenant.');
  }
  const pidsLimit = options.pidsLimit ?? 128;
  if (!Number.isSafeInteger(pidsLimit) || pidsLimit <= 0) throw new PodmanLauncherError('RESOURCE_LIMIT', 'Podman PID limit must be positive.');
  const image = spec.image.includes('@sha256:') ? spec.image : `${spec.image}@${spec.imageDigest}`;
  return {
    runtimeSocket: options.runtimeSocket,
    argv: [
      'run', '--rm', '--detach', '--name', `mibbeacon-worker-${spec.tenantId}`,
      '--user', '10001:10001', '--read-only', '--cap-drop=ALL',
      '--security-opt=no-new-privileges', '--pids-limit', String(pidsLimit),
      '--memory', options.memoryLimit ?? '512m', '--cpus', options.cpuLimit ?? '1',
      '--network', options.network, '--volume', `${expectedVolume}:/tenant:rw`, image,
    ],
    security: {
      rootless: true,
      user: '10001:10001',
      readOnlyRoot: true,
      capDrop: 'ALL',
      noNewPrivileges: true,
      pidsLimit,
      memoryLimit: options.memoryLimit ?? '512m',
      cpuLimit: options.cpuLimit ?? '1',
    },
  };
}

function isDedicatedSocket(value: string): boolean {
  return typeof value === 'string'
    && value.startsWith('/')
    && !value.includes('\0')
    && !/(?:^|\/)(?:var\/run|run\/podman|docker\.sock|containerd)/i.test(value);
}
