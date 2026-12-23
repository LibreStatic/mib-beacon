import { isTenantVolumeName } from './tenant-volume';
import {
  normalizeWorkerLaunchSpec,
  type NormalizedWorkerLaunchSpec,
  type WorkerHandle,
  type WorkerLaunchContext,
  type WorkerLauncher,
} from './worker-launcher';

export type DockerRuntimeMode = 'rootless' | 'rootful';

export interface DockerLauncherOptions {
  readonly workerImage: string;
  readonly network: string;
  /** Host-managed, per-tenant directory mounted only at /run/mibbeacon. */
  readonly ipcRoot: string;
  /** Declares whether the selected Docker daemon is expected to be rootless. */
  readonly rootless: boolean;
  /**
   * Optional canonical spelling for the selected daemon mode. When present it
   * must agree with `rootless`; omitting it keeps the existing boolean API.
   */
  readonly runtimeMode?: DockerRuntimeMode;
  /**
   * Rootful Docker is a deliberate host-trust decision. It must be opted into
   * independently instead of being inferred from a missing rootless setting.
   */
  readonly allowRootful?: boolean;
  readonly memoryLimit?: string;
  readonly cpuLimit?: string;
  readonly pidsLimit?: number;
  readonly execute?: (plan: DockerLaunchPlan) => Promise<WorkerHandle>;
  /** Give every tenant its own network so workers cannot reach each other. */
  readonly networkPerTenant?: boolean;
  /** Labels that identify the containers this appliance owns. */
  readonly applianceScope?: string;
  /** Scopes the container and network names when appliances share a daemon. */
  readonly applianceId?: string;
  /** Host UDP port forwarded to a tenant's trap receiver. */
  readonly trapPorts?: ReadonlyMap<string, number>;
}

export function tenantNetworkName(prefix: string, tenantId: string): string {
  return `${prefix}-${tenantId}`;
}

export function workerContainerName(tenantId: string, applianceId?: string): string {
  return `mibbeacon-worker-${applianceId ? `${applianceId}-` : ''}${tenantId}`;
}

export interface DockerLaunchPlan {
  readonly argv: readonly string[];
  readonly security: {
    /** These are capability declarations, not runtime verification. */
    readonly runtime: 'docker';
    readonly runtimeMode: DockerRuntimeMode;
    readonly rootless: boolean;
    readonly rootful: boolean;
    readonly rootlessCapability: 'required' | 'not-required';
    readonly rootfulAuthorization: 'not-applicable' | 'explicit';
    readonly isolation: 'requires-docker-rootless' | 'requires-docker-rootful';
    readonly user: '10001:10001';
    readonly readOnlyRoot: true;
    readonly capDrop: 'ALL';
    readonly noNewPrivileges: true;
    readonly pidsLimit: number;
    readonly memoryLimit: string;
    readonly cpuLimit: string;
    readonly ipcSource: string;
    readonly ipcTarget: '/run/mibbeacon';
  };
}

export class DockerLauncherError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'DockerLauncherError';
  }
}

export class DockerWorkerLauncher implements WorkerLauncher {
  constructor(private readonly options: DockerLauncherOptions) {
    validateDockerOptions(options);
  }

  async launch(
    specValue: NormalizedWorkerLaunchSpec,
    context: WorkerLaunchContext,
  ): Promise<WorkerHandle> {
    const plan = buildDockerLaunchPlan(specValue, context, this.options);
    if (!this.options.execute)
      throw new DockerLauncherError(
        'NOT_CONFIGURED',
        'Docker execution is not configured for this environment.',
      );
    return this.options.execute(plan);
  }
}

export function buildDockerLaunchPlan(
  specValue: NormalizedWorkerLaunchSpec,
  context: WorkerLaunchContext,
  options: DockerLauncherOptions,
): DockerLaunchPlan {
  validateDockerOptions(options);
  const spec = normalizeWorkerLaunchSpec(specValue);
  if (spec.tenantId !== context.tenantId)
    throw new DockerLauncherError(
      'TENANT_MISMATCH',
      'Docker launch context does not match the tenant spec.',
    );
  if (spec.environment !== 'production' || !spec.imageDigest)
    throw new DockerLauncherError(
      'IMAGE_DIGEST_REQUIRED',
      'Production Docker workers require an explicit image digest.',
    );
  const expectedVolume = spec.mounts[0]?.source;
  if (
    spec.mounts.length !== 1 ||
    spec.mounts[0]?.kind !== 'tenant-volume' ||
    !isTenantVolumeName(spec.tenantId, expectedVolume) ||
    spec.mounts[0].target !== '/tenant'
  ) {
    throw new DockerLauncherError(
      'TENANT_VOLUME_MISMATCH',
      'Docker workers may mount only the matching managed tenant volume at /tenant.',
    );
  }

  const pidsLimit = options.pidsLimit ?? 128;
  const memoryLimit = options.memoryLimit ?? '512m';
  const cpuLimit = options.cpuLimit ?? '1';
  validateLimits(pidsLimit, memoryLimit, cpuLimit);
  const runtimeMode = resolveRuntimeMode(options);
  const image = spec.image.includes('@sha256:') ? spec.image : `${spec.image}@${spec.imageDigest}`;
  const ipcSource = `${options.ipcRoot}/${spec.tenantId}`;

  return {
    argv: [
      'run',
      '--rm',
      '--detach',
      '--name',
      workerContainerName(spec.tenantId, options.applianceId),
      ...(options.applianceScope
        ? [
            '--label',
            `io.mibbeacon.appliance=${options.applianceScope}`,
            '--label',
            `io.mibbeacon.tenant-id=${spec.tenantId}`,
          ]
        : []),
      ...(options.trapPorts?.has(spec.tenantId)
        ? [
            '--publish',
            `${options.trapPorts.get(spec.tenantId)}:${options.trapPorts.get(spec.tenantId)}/udp`,
          ]
        : []),
      '--user',
      '10001:10001',
      '--read-only',
      '--tmpfs',
      '/tmp:rw,noexec,nosuid,size=64m',
      '--cap-drop=ALL',
      '--security-opt=no-new-privileges',
      '--pids-limit',
      String(pidsLimit),
      '--memory',
      memoryLimit,
      '--cpus',
      cpuLimit,
      '--network',
      options.networkPerTenant
        ? tenantNetworkName(options.network, spec.tenantId)
        : options.network,
      '--volume',
      `${expectedVolume}:/tenant:rw`,
      '--mount',
      `type=bind,src=${ipcSource},dst=/run/mibbeacon`,
      '--env',
      'MIB_BEACON_WORKER_RUN=true',
      '--env',
      `MIB_BEACON_WORKER_TENANT_ID=${spec.tenantId}`,
      '--env',
      `MIB_BEACON_WORKER_GENERATION=${context.generation}`,
      image,
    ],
    security: {
      runtime: 'docker',
      runtimeMode,
      rootless: runtimeMode === 'rootless',
      rootful: runtimeMode === 'rootful',
      rootlessCapability: runtimeMode === 'rootless' ? 'required' : 'not-required',
      rootfulAuthorization: runtimeMode === 'rootful' ? 'explicit' : 'not-applicable',
      isolation:
        runtimeMode === 'rootless' ? 'requires-docker-rootless' : 'requires-docker-rootful',
      user: '10001:10001',
      readOnlyRoot: true,
      capDrop: 'ALL',
      noNewPrivileges: true,
      pidsLimit,
      memoryLimit,
      cpuLimit,
      ipcSource,
      ipcTarget: '/run/mibbeacon',
    },
  };
}

function validateDockerOptions(options: DockerLauncherOptions): void {
  resolveRuntimeMode(options);
  if (
    !options.network ||
    !/^[a-z0-9][a-z0-9_.-]*$/i.test(options.network) ||
    options.network.includes('/')
  ) {
    throw new DockerLauncherError(
      'NETWORK',
      'Docker worker network must be an opaque managed name.',
    );
  }
  validateLimits(options.pidsLimit ?? 128, options.memoryLimit ?? '512m', options.cpuLimit ?? '1');
  validateIpcRoot(options.ipcRoot);
}

function validateIpcRoot(value: string): void {
  if (
    typeof value !== 'string' ||
    !value.startsWith('/') ||
    value.endsWith('/') ||
    value.includes('\0') ||
    value.split('/').includes('..') ||
    value === '/' ||
    /(?:^|\/)var\/run\/docker(?:\/|$)|(?:^|\/)run\/docker(?:\/|$)|(?:^|\/)var\/lib\/docker(?:\/|$)/i.test(
      value,
    )
  ) {
    throw new DockerLauncherError(
      'UNSAFE_IPC_ROOT',
      'Docker worker IPC root must be a dedicated absolute host directory.',
    );
  }
}

function resolveRuntimeMode(options: DockerLauncherOptions): DockerRuntimeMode {
  if (typeof options.rootless !== 'boolean') {
    throw new DockerLauncherError(
      'RUNTIME_MODE_REQUIRED',
      'Docker launcher requires an explicit rootless or rootful runtime declaration.',
    );
  }

  const inferredMode: DockerRuntimeMode = options.rootless ? 'rootless' : 'rootful';
  if (options.runtimeMode !== undefined && options.runtimeMode !== inferredMode) {
    throw new DockerLauncherError(
      'RUNTIME_MODE_MISMATCH',
      'Docker runtimeMode must agree with the rootless declaration.',
    );
  }
  if (inferredMode === 'rootful' && options.allowRootful !== true) {
    throw new DockerLauncherError(
      'ROOTFUL_NOT_AUTHORIZED',
      'Rootful Docker requires an explicit allowRootful:true authorization.',
    );
  }
  if (inferredMode === 'rootless' && options.allowRootful === true) {
    throw new DockerLauncherError(
      'ROOTFUL_AUTHORIZATION_CONFLICT',
      'allowRootful:true is only valid for an explicitly rootful Docker runtime.',
    );
  }
  return options.runtimeMode ?? inferredMode;
}

function validateLimits(pidsLimit: number, memoryLimit: string, cpuLimit: string): void {
  if (!Number.isSafeInteger(pidsLimit) || pidsLimit <= 0)
    throw new DockerLauncherError('RESOURCE_LIMIT', 'Docker PID limit must be positive.');
  if (!/^[0-9]+(?:[bkmg]|bytes)?$/i.test(memoryLimit))
    throw new DockerLauncherError(
      'RESOURCE_LIMIT',
      'Docker memory limit must be a simple positive quantity.',
    );
  if (!/^(?:0|[0-9]+(?:\.[0-9]+)?)$/.test(cpuLimit))
    throw new DockerLauncherError(
      'RESOURCE_LIMIT',
      'Docker CPU limit must be a positive quantity.',
    );
}
