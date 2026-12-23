/**
 * Tenant worker runtime from the environment, shared by the server and the maintenance
 * command line so that both launch workers under the same policy.
 */
import { existsSync } from 'node:fs';
import { lstat, rm } from 'node:fs/promises';

import type { ControlPlaneStore } from '@mibbeacon/control-plane';

import { resolveDaemonTrust } from '../workers/daemon-probe';
import { createDockerCommandRunner } from '../workers/docker-runtime';
import {
  createDockerTenantWorkerIntegration,
  createDockerTenantWorkerSpec,
  type DockerTenantWorkerIntegration,
} from '../workers/docker-tenant-integration';
import type { TenantWorkerIntegration } from '../workers/integration';
import {
  createLocalTenantWorkerIntegration,
  localTenantDirectory,
} from '../workers/local-tenant-integration';
import { deriveTenantVolumeName } from '../workers/tenant-volume';
import { loadApplianceIdentity, volumeScope } from './identity';
import { createTenantDataHost, type TenantDataHost } from './tenant-host';

// Only used to derive the in-process worker spec, which never pulls an image.
const LOCAL_WORKER_IMAGE = `local/worker@sha256:${'0'.repeat(64)}`;

export interface ApplianceRuntime {
  readonly kind: 'docker' | 'in-process';
  specFor(
    tenantId: string,
    volumeRevision: number,
  ): ReturnType<typeof createDockerTenantWorkerSpec>;
  /** The long-running server's workers, after leftovers of an unclean stop are removed. */
  createWorkers(store: ControlPlaneStore, masterKey: Buffer): Promise<TenantWorkerIntegration>;
  maintenanceHost(workers: TenantWorkerIntegration): TenantDataHost;
  /** A private set of workers for an offline command. */
  offlineHost(store: ControlPlaneStore, masterKey: Buffer): TenantDataHost;
}

export async function createApplianceRuntime(
  env: NodeJS.ProcessEnv,
  dataDir: string,
): Promise<ApplianceRuntime> {
  const kind = env.MIB_BEACON_TENANT_WORKER_RUNTIME ?? 'in-process';
  if (kind !== 'docker' && kind !== 'in-process')
    throw new Error('MIB_BEACON_TENANT_WORKER_RUNTIME must be docker or in-process.');
  const maxActiveWorkers = positiveSetting(env, 'MIB_BEACON_MAX_ACTIVE_WORKERS');

  if (kind === 'in-process') {
    const specFor = (tenantId: string, revision: number) =>
      createDockerTenantWorkerSpec(tenantId, LOCAL_WORKER_IMAGE, revision);
    const create = (store: ControlPlaneStore, masterKey: Buffer) =>
      createLocalTenantWorkerIntegration({
        controlPlane: store,
        tenantKeyMasterKey: masterKey,
        dataDir,
      });
    const removeVolume = (tenantId: string, revision: number) =>
      rm(localTenantDirectory(dataDir, tenantId, revision), { recursive: true, force: true });
    const volumeExists = async (tenantId: string, revision: number) =>
      existsSync(localTenantDirectory(dataDir, tenantId, revision));
    const host = (workers: TenantWorkerIntegration, owned: boolean) =>
      createTenantDataHost({ workers, specFor, removeVolume, volumeExists, owned });
    return {
      kind,
      specFor,
      createWorkers: async (store, masterKey) => create(store, masterKey),
      maintenanceHost: (workers) => host(workers, false),
      offlineHost: (store, masterKey) => host(create(store, masterKey), true),
    };
  }

  const workerImage = required(env, 'MIB_BEACON_WORKER_IMAGE');
  const ipcRoot = required(env, 'MIB_BEACON_WORKER_IPC_ROOT');
  const dockerBinary = env.MIB_BEACON_DOCKER_BINARY;
  const expected = env.MIB_BEACON_DOCKER_DAEMON_TRUST?.trim() || undefined;
  if (expected !== undefined && expected !== 'rootful' && expected !== 'rootless')
    throw new Error('MIB_BEACON_DOCKER_DAEMON_TRUST must be rootful or rootless.');
  const allowRootful = env.MIB_BEACON_DOCKER_ALLOW_ROOTFUL === 'true';
  if (!allowRootful) await assertRuntimeSocketOwner(env);
  // The daemon reports its own mode; MIB_BEACON_DOCKER_DAEMON_TRUST only asserts it.
  const { trust, warnings } = await resolveDaemonTrust(
    createDockerCommandRunner({ daemonTrust: 'rootless', dockerBinary }),
    allowRootful,
  );
  if (expected !== undefined && expected !== trust)
    throw new Error(
      `MIB_BEACON_DOCKER_DAEMON_TRUST is ${expected}, but the daemon reports it is ${trust}.`,
    );
  for (const warning of warnings) console.warn(warning);

  const identity = await loadApplianceIdentity(dataDir);
  const scopeFor = (tenantId: string, revision: number) =>
    volumeScope(identity, tenantId, revision);
  const volumeName = (tenantId: string, revision: number) =>
    deriveTenantVolumeName(tenantId, revision, scopeFor(tenantId, revision));
  const specFor = (tenantId: string, revision: number) =>
    createDockerTenantWorkerSpec(tenantId, workerImage, revision, scopeFor(tenantId, revision));
  const run = createDockerCommandRunner({ daemonTrust: trust, dockerBinary });
  const volumeExists = async (tenantId: string, revision: number) => {
    const name = volumeName(tenantId, revision);
    const result = await run(['volume', 'inspect', name]);
    if (result.code === 0) return true;
    if (/no such volume/i.test(result.stderr)) return false;
    throw new Error(`Tenant volume ${name} could not be inspected.`);
  };
  const removeVolume = async (tenantId: string, revision: number) => {
    const name = volumeName(tenantId, revision);
    for (let attempt = 0; ; attempt += 1) {
      const result = await run(['volume', 'rm', name]);
      if (result.code === 0 || /no such volume/i.test(result.stderr)) return;
      if (attempt >= 20) throw new Error(`Tenant volume ${name} could not be removed.`);
      // A stopped --rm container releases its volume a moment later.
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  };
  const create = (
    store: ControlPlaneStore,
    masterKey: Buffer,
    offline: boolean,
  ): DockerTenantWorkerIntegration =>
    createDockerTenantWorkerIntegration({
      controlPlane: store,
      tenantKeyMasterKey: masterKey,
      workerImage,
      network: env.MIB_BEACON_WORKER_NETWORK ?? 'mibbeacon-workers',
      ipcRoot,
      daemonTrust: trust,
      ...(trust === 'rootful' ? { allowRootful } : {}),
      dockerBinary,
      ipcGroupId: configuredIpcGroup(env),
      maxActiveWorkers,
      rssWarningBytes: positiveSetting(env, 'MIB_BEACON_WORKER_RSS_WARNING_BYTES'),
      applianceId: identity.id,
      adoptedInstallation: identity.legacyVolumes.size > 0,
      ...(offline
        ? { healthCheckIntervalMs: 0 }
        : { trapPorts: parseTrapPorts(env.MIB_BEACON_WORKER_TRAP_PORTS) }),
    });
  const host = (workers: TenantWorkerIntegration, owned: boolean, prepare?: () => Promise<void>) =>
    createTenantDataHost({ workers, specFor, removeVolume, volumeExists, owned, prepare });
  return {
    kind,
    specFor,
    createWorkers: async (store, masterKey) => {
      const workers = create(store, masterKey, false);
      await workers.reconcile();
      return workers;
    },
    maintenanceHost: (workers) => host(workers, false),
    // The offline command holds the installation lock, so any worker still
    // present is a leftover whose name would collide with the new one.
    offlineHost: (store, masterKey) => {
      const workers = create(store, masterKey, true);
      return host(workers, true, () => workers.removeOrphans());
    },
  };
}

/**
 * A rootless runtime socket belongs to the user that runs this process. One owned by
 * anybody else, including the host's root, is refused.
 */
export async function assertRuntimeSocketOwner(
  env: NodeJS.ProcessEnv,
  uid: number | undefined = process.getuid?.(),
): Promise<void> {
  const host = env.DOCKER_HOST?.trim();
  if (host && !host.startsWith('unix://')) return;
  const socket = host ? host.slice('unix://'.length) : '/var/run/docker.sock';
  const stats = await lstat(socket).catch(() => null);
  if (stats?.isSocket() && uid !== undefined && stats.uid !== uid)
    throw new Error(
      `The container runtime socket ${socket} belongs to user ${stats.uid}, not to this process (user ${uid}). Use your own rootless runtime socket.`,
    );
}

function required(env: NodeJS.ProcessEnv, name: string): string {
  const value = env[name]?.trim();
  if (!value) throw new Error(`${name} is required for the configured worker runtime.`);
  return value;
}

export function positiveSetting(env: NodeJS.ProcessEnv, name: string): number | undefined {
  const value = env[name]?.trim();
  if (!value) return undefined;
  if (!/^[1-9][0-9]{0,8}$/.test(value)) throw new Error(`${name} must be a positive integer.`);
  return Number(value);
}

function configuredIpcGroup(env: NodeJS.ProcessEnv): number | undefined {
  const value = env.MIB_BEACON_WORKER_IPC_GID?.trim();
  if (!value) return undefined;
  if (!/^[1-9][0-9]*$/.test(value))
    throw new Error('MIB_BEACON_WORKER_IPC_GID must be a group ID.');
  return Number(value);
}

/** `<tenant-id>=<udp-port>` pairs, comma separated. */
function parseTrapPorts(value: string | undefined): Map<string, number> {
  const ports = new Map<string, number>();
  for (const entry of value?.split(',').filter((item) => item.trim()) ?? []) {
    const match = entry.trim().match(/^([0-9a-f-]{36})=([0-9]{1,5})$/i);
    const port = Number(match?.[2]);
    if (!match || port < 1 || port > 65_535 || [...ports.values()].includes(port))
      throw new Error('MIB_BEACON_WORKER_TRAP_PORTS must be unique <tenant-id>=<port> pairs.');
    ports.set(match[1]!.toLowerCase(), port);
  }
  return ports;
}
