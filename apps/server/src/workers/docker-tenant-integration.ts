import {
  decryptTenantKeyEnvelope,
  type ControlPlaneStore,
} from '@mibbeacon/control-plane';

import { createTenantWorkerIntegration, type TenantWorkerIntegration } from './integration';
import { createDockerWorkerTransportFactory } from './docker-worker-transport';
import {
  createDockerCliExecutor,
  type DockerCliRuntimeOptions,
  type DockerDaemonTrust,
  type DockerWorkerContext,
} from './docker-runtime';
import { DockerWorkerLauncher, type DockerLaunchPlan } from './docker-launcher';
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
}

/**
 * Production composition for the explicit Docker worker path. Tenant keys are
 * read from the control DB only long enough for the authenticated bootstrap;
 * they are never put in Docker CLI arguments or environment variables.
 */
export function createDockerTenantWorkerIntegration(
  options: DockerTenantWorkerIntegrationOptions,
): TenantWorkerIntegration {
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

  const execute = createDockerCliExecutor({
    ...options,
    resolveWorkerContext,
  });
  const launcher = new DockerWorkerLauncher({
    workerImage: options.workerImage,
    network: options.network,
    ipcRoot: options.ipcRoot,
    rootless: options.daemonTrust === 'rootless',
    runtimeMode: options.daemonTrust,
    ...(options.daemonTrust === 'rootful' ? { allowRootful: options.allowRootful === true } : {}),
    execute,
  });
  const transportFactory = createDockerWorkerTransportFactory({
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

  return createTenantWorkerIntegration({
    launcher,
    transportFactory,
    lifecycleStateStore: options.controlPlane,
    maxActiveWorkers: options.maxActiveWorkers,
    maxPendingRequests: options.maxPendingRequests,
    maxConcurrentRequests: options.maxConcurrentRequests,
    maxSubscribers: options.maxSubscribers,
    drainTimeoutMs: options.drainTimeoutMs,
    shutdownTimeoutMs: options.shutdownTimeoutMs,
  });
}

export function createDockerTenantWorkerSpec(
  tenantId: string,
  workerImage: string,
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
        source: deriveTenantVolumeName(normalizedTenantId),
        target: '/tenant',
        kind: 'tenant-volume',
      },
    ],
  };
}

export class DockerTenantWorkerIntegrationError extends Error {
  constructor(readonly code: 'MASTER_KEY' | 'WORKER_IMAGE' | 'TENANT_ID' | 'TENANT_KEY_MISSING', message: string) {
    super(message);
    this.name = 'DockerTenantWorkerIntegrationError';
  }
}

function resolveWorkerContext(plan: DockerLaunchPlan): DockerWorkerContext {
  const values = optionValues(plan.argv, '--env');
  const tenantId = values.find((value) => WORKER_TENANT_ENV.test(value))?.match(WORKER_TENANT_ENV)?.[1];
  const generationText = values.find((value) => WORKER_GENERATION_ENV.test(value))?.match(WORKER_GENERATION_ENV)?.[1];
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
