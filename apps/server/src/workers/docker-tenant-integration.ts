import { createHash } from 'node:crypto';

import { decryptTenantKeyEnvelope, type ControlPlaneStore } from '@mibbeacon/control-plane';

import { createTenantWorkerIntegration, type TenantWorkerIntegration } from './integration';
import { createDockerWorkerTransportFactory } from './docker-worker-transport';
import { MAX_WORKER_FRAME_BYTES } from './protocol';
import {
  createDockerCliExecutor,
  createDockerCommandRunner,
  type DockerCliRuntimeOptions,
  type DockerDaemonTrust,
  type DockerWorkerContext,
} from './docker-runtime';
import {
  DockerWorkerLauncher,
  tenantNetworkName,
  workerContainerName,
  type DockerLaunchPlan,
} from './docker-launcher';
import { deriveTenantVolumeName } from './tenant-volume';

const TENANT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const IMAGE_DIGEST = /@(sha256:[0-9a-f]{64})$/i;
const WORKER_TENANT_ENV = /^MIB_BEACON_WORKER_TENANT_ID=(.+)$/;
const WORKER_GENERATION_ENV = /^MIB_BEACON_WORKER_GENERATION=([1-9][0-9]*)$/;

export interface DockerTenantWorkerIntegrationOptions extends DockerCliRuntimeOptions {
  readonly controlPlane: ControlPlaneStore;
  /** The appliance master key is retained by the control-plane owner. */
  readonly tenantKeyMasterKey: Uint8Array;
  readonly workerImage: string;
  readonly network: string;
  /** Must be the same host path visible to the Docker daemon and control process. */
  readonly ipcRoot: string;
  readonly daemonTrust: DockerDaemonTrust;
  readonly allowRootful?: boolean;
  readonly maxActiveWorkers?: number;
  readonly maxPendingRequests?: number;
  readonly maxConcurrentRequests?: number;
  readonly maxSubscribers?: number;
  readonly drainTimeoutMs?: number;
  readonly shutdownTimeoutMs?: number;
  readonly healthCheckIntervalMs?: number;
  readonly rssWarningBytes?: number;
  readonly ipcGroupId?: number;
  readonly trapPorts?: ReadonlyMap<string, number>;
  /** Identifies this appliance in container, network and volume names on a shared daemon. */
  readonly applianceId?: string;
  /** Set when the appliance ran before it had an ID, so its old containers are removed too. */
  readonly adoptedInstallation?: boolean;
}

/** Group shared by the control image and the worker image (GID 10001 in both). */
export const DEFAULT_IPC_GROUP_ID = 10001;

export interface DockerTenantWorkerIntegration extends TenantWorkerIntegration {
  /** Removes containers left behind by an unclean shutdown and resets persisted states. */
  reconcile(): Promise<void>;
  /** Removes this appliance's worker containers. Only safe while no server owns them. */
  removeOrphans(): Promise<void>;
}

/**
 * Production composition for the explicit Docker worker path. Tenant keys are
 * read from the control DB only long enough for the authenticated bootstrap;
 * they are never put in Docker CLI arguments or environment variables.
 */
export function createDockerTenantWorkerIntegration(
  options: DockerTenantWorkerIntegrationOptions,
): DockerTenantWorkerIntegration {
  if (options.tenantKeyMasterKey.byteLength !== 32)
    throw new DockerTenantWorkerIntegrationError(
      'MASTER_KEY',
      'Docker tenant workers require a 32-byte appliance master key.',
    );
  if (!IMAGE_DIGEST.test(options.workerImage))
    throw new DockerTenantWorkerIntegrationError(
      'WORKER_IMAGE',
      'Docker tenant workers require an image pinned by sha256 digest.',
    );

  // Unix socket addresses are limited to 107 bytes on Linux.
  const longestSocket = `${options.ipcRoot}/${'0'.repeat(36)}/worker.sock`;
  if (Buffer.byteLength(longestSocket) > 107)
    throw new DockerTenantWorkerIntegrationError(
      'IPC_ROOT',
      `The worker IPC root may be at most ${107 - (Buffer.byteLength(longestSocket) - Buffer.byteLength(options.ipcRoot))} bytes long, or worker sockets cannot be opened.`,
    );
  // Separates appliances that share a daemon. Older releases derived it from the IPC root.
  const legacyScope = createHash('sha256').update(options.ipcRoot).digest('hex').slice(0, 16);
  const applianceScope = options.applianceId ?? legacyScope;
  const networkPrefix = options.applianceId
    ? `${options.network}-${options.applianceId}`
    : options.network;
  const orphanScopes =
    options.adoptedInstallation && applianceScope !== legacyScope
      ? [applianceScope, legacyScope]
      : [applianceScope];
  const run = createDockerCommandRunner(options);
  const removeContainer = async (name: string) => {
    // An exited `--rm` container keeps its name until Docker finishes removing it.
    for (let attempt = 0; attempt < 50; attempt += 1) {
      const result = await run(['rm', '--force', name]);
      if (!/removal of container .* is already in progress/i.test(result.stderr)) return;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  };
  const execute = createDockerCliExecutor({
    ...options,
    resolveWorkerContext,
    ipcGroupId: options.ipcGroupId ?? DEFAULT_IPC_GROUP_ID,
    watchExit: true,
    prepareLaunch: async (context) => {
      // A previous container with the fixed tenant name would make `docker run` fail.
      await removeContainer(workerContainerName(context.tenantId, options.applianceId));
      const network = tenantNetworkName(networkPrefix, context.tenantId);
      if ((await run(['network', 'inspect', network])).code === 0) return;
      // `isolate` keeps Podman from routing between networks; Docker does so by default.
      const created = await run([
        'network',
        'create',
        '--label',
        `io.mibbeacon.appliance=${applianceScope}`,
        '--opt',
        'isolate=true',
        network,
      ]);
      if (created.code !== 0)
        throw new Error(`Tenant network creation failed: ${created.stderr.trim().slice(0, 256)}`);
    },
    afterStop: async (context) => {
      await run(['network', 'rm', tenantNetworkName(networkPrefix, context.tenantId)]);
    },
  });
  const launcher = new DockerWorkerLauncher({
    workerImage: options.workerImage,
    network: networkPrefix,
    applianceId: options.applianceId,
    ipcRoot: options.ipcRoot,
    rootless: options.daemonTrust === 'rootless',
    runtimeMode: options.daemonTrust,
    ...(options.daemonTrust === 'rootful' ? { allowRootful: options.allowRootful === true } : {}),
    execute,
    networkPerTenant: true,
    applianceScope,
    trapPorts: options.trapPorts,
  });
  const transportFactory = createDockerWorkerTransportFactory({
    maxBytes: MAX_WORKER_FRAME_BYTES,
    socketPath: (context) => `${options.ipcRoot}/${context.tenantId}/worker.sock`,
    tenantKey: (context) => {
      const envelope = options.controlPlane.getTenantKeyEnvelope(context.tenantId);
      if (!envelope)
        throw new DockerTenantWorkerIntegrationError(
          'TENANT_KEY_MISSING',
          'Tenant worker key provisioning is incomplete.',
        );
      return decryptTenantKeyEnvelope(
        context.tenantId,
        envelope.encryptedKey,
        options.tenantKeyMasterKey,
      );
    },
  });

  const integration = createTenantWorkerIntegration({
    launcher,
    initialGeneration: (tenantId) =>
      options.controlPlane.getWorkerLifecycleState(tenantId)?.generation ?? 0,
    healthCheckIntervalMs: options.healthCheckIntervalMs,
    rssWarningBytes: options.rssWarningBytes,
    transportFactory,
    lifecycleStateStore: options.controlPlane,
    maxActiveWorkers: options.maxActiveWorkers,
    maxPendingRequests: options.maxPendingRequests,
    maxConcurrentRequests: options.maxConcurrentRequests,
    maxSubscribers: options.maxSubscribers,
    drainTimeoutMs: options.drainTimeoutMs,
    shutdownTimeoutMs: options.shutdownTimeoutMs,
  });
  const removeOrphans = async () => {
    for (const scope of orphanScopes) {
      const listed = await run([
        'ps',
        '--all',
        '--quiet',
        '--filter',
        `label=io.mibbeacon.appliance=${scope}`,
      ]);
      if (listed.code !== 0)
        throw new Error(`Could not list worker containers: ${listed.stderr.trim().slice(0, 256)}`);
      for (const id of listed.stdout.split(/\s+/).filter(Boolean)) await removeContainer(id);
    }
  };
  return {
    ...integration,
    removeOrphans,
    reconcile: async () => {
      await removeOrphans();
      // No worker survives a restart, so nothing persisted as active is true any more.
      for (const worker of options.controlPlane.listWorkerLifecycleStates())
        if (worker.state !== 'stopped' && worker.state !== 'quarantined')
          options.controlPlane.upsertWorkerLifecycleState({
            tenantId: worker.tenantId,
            state: 'stopped',
            generation: worker.generation,
            reason: 'reconciled after control-plane restart',
          });
    },
  };
}

export function createDockerTenantWorkerSpec(
  tenantId: string,
  workerImage: string,
  volumeRevision = 0,
  /** Undefined for a volume created before appliances had IDs. */
  volumeApplianceId?: string,
): {
  tenantId: string;
  image: string;
  imageDigest?: string;
  environment: 'production';
  mounts: readonly [{ source: string; target: '/tenant'; kind: 'tenant-volume' }];
} {
  if (!TENANT_ID.test(tenantId))
    throw new DockerTenantWorkerIntegrationError('TENANT_ID', 'Tenant ID must be a UUID.');
  const normalizedTenantId = tenantId.toLowerCase();
  const digest = workerImage.match(IMAGE_DIGEST)?.[1];
  return {
    tenantId: normalizedTenantId,
    image: workerImage,
    ...(digest ? { imageDigest: digest } : {}),
    environment: 'production',
    mounts: [
      {
        source: deriveTenantVolumeName(normalizedTenantId, volumeRevision, volumeApplianceId),
        target: '/tenant',
        kind: 'tenant-volume',
      },
    ],
  };
}

export class DockerTenantWorkerIntegrationError extends Error {
  constructor(
    readonly code: 'MASTER_KEY' | 'WORKER_IMAGE' | 'TENANT_ID' | 'TENANT_KEY_MISSING' | 'IPC_ROOT',
    message: string,
  ) {
    super(message);
    this.name = 'DockerTenantWorkerIntegrationError';
  }
}

function resolveWorkerContext(plan: DockerLaunchPlan): DockerWorkerContext {
  const values = optionValues(plan.argv, '--env');
  const tenantId = values
    .find((value) => WORKER_TENANT_ENV.test(value))
    ?.match(WORKER_TENANT_ENV)?.[1];
  const generationText = values
    .find((value) => WORKER_GENERATION_ENV.test(value))
    ?.match(WORKER_GENERATION_ENV)?.[1];
  const generation = generationText ? Number(generationText) : undefined;
  if (!tenantId || !TENANT_ID.test(tenantId) || !generation || !Number.isSafeInteger(generation)) {
    throw new Error('Docker worker runtime context is invalid.');
  }
  return { tenantId: tenantId.toLowerCase(), generation };
}

function optionValues(argv: readonly string[], option: string): string[] {
  const values: string[] = [];
  for (let index = 0; index < argv.length; index += 1) {
    if (argv[index] !== option) continue;
    const value = argv[index + 1];
    if (!value) throw new Error(`Docker worker ${option} value is missing.`);
    values.push(value);
    index += 1;
  }
  return values;
}
