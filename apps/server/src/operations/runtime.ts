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
import { deriveTenantVolumeName, volumeApplianceId } from '../workers/tenant-volume';
import { loadApplianceIdentity } from './identity';
import { controlDatabasePath } from './installation';
import { createTenantDataHost, type TenantDataHost } from './tenant-host';
import {
  adoptTenantVolumes,
  forgetTenantVolumes,
  LOCAL_APPLIANCE,
  recordedScope,
  recordVolume,
  volumesOfDatabase,
  type VolumeOwner,
} from './volumes';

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
  /**
   * A private set of workers for an offline command. `databasePath` is the control database
   * behind `store`, which records the volumes they may use; the live one by default.
   */
  offlineHost(store: ControlPlaneStore, masterKey: Buffer, databasePath?: string): TenantDataHost;
}

export async function createApplianceRuntime(
  env: NodeJS.ProcessEnv,
  dataDir: string,
): Promise<ApplianceRuntime> {
  const kind = env.MIB_BEACON_TENANT_WORKER_RUNTIME ?? 'in-process';
  if (kind !== 'docker' && kind !== 'in-process')
    throw new Error('MIB_BEACON_TENANT_WORKER_RUNTIME must be docker or in-process.');
  const maxActiveWorkers = positiveSetting(env, 'MIB_BEACON_MAX_ACTIVE_WORKERS');

  // Only container volumes live in a namespace that other appliances share.
  const identity = kind === 'docker' ? await loadApplianceIdentity(dataDir) : null;
  const live = controlDatabasePath(dataDir);
  const owner: VolumeOwner = {
    applianceId: identity?.id ?? LOCAL_APPLIANCE,
    ownScope: identity?.id ?? '',
    legacyVolumes: identity?.legacyVolumes ?? new Set(),
  };
  // Before anything migrates the database, because that hides which release wrote it.
  adoptTenantVolumes(live, owner);
  const records = {
    ownScope: owner.ownScope,
    volumesOf: (database: string) => volumesOfDatabase(database, owner),
    forgetVolumes: (database: string) => forgetTenantVolumes(database, owner.applianceId),
  };

  if (kind === 'in-process') {
    const specFor = (tenantId: string, revision: number) =>
      createDockerTenantWorkerSpec(tenantId, LOCAL_WORKER_IMAGE, revision);
    const create = (store: ControlPlaneStore, masterKey: Buffer, database: string) => {
      adoptTenantVolumes(database, owner);
      return createLocalTenantWorkerIntegration({
        controlPlane: store,
        tenantKeyMasterKey: masterKey,
        dataDir,
        volumes: {
          expected: (tenantId, revision) =>
            recordedScope(database, tenantId, revision) !== undefined,
          record: (tenantId, revision) => recordVolume(database, { tenantId, revision, scope: '' }),
        },
      });
    };
    const host = (workers: TenantWorkerIntegration, owned: boolean) =>
      createTenantDataHost({
        ...records,
        workers,
        specFor,
        owned,
        volumeName: (tenantId, revision) => localTenantDirectory(dataDir, tenantId, revision),
        removeVolume: (tenantId, revision) =>
          rm(localTenantDirectory(dataDir, tenantId, revision), { recursive: true, force: true }),
        volumeExists: async (tenantId, revision) =>
          existsSync(localTenantDirectory(dataDir, tenantId, revision)),
      });
    return {
      kind,
      specFor,
      createWorkers: async (store, masterKey) => create(store, masterKey, live),
      maintenanceHost: (workers) => host(workers, false),
      offlineHost: (store, masterKey, database = live) =>
        host(create(store, masterKey, database), true),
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

  const scopeFor = (database: string, tenantId: string, revision: number) =>
    recordedScope(database, tenantId, revision) ?? owner.ownScope;
  const specsOf = (database: string) => (tenantId: string, revision: number) =>
    createDockerTenantWorkerSpec(
      tenantId,
      workerImage,
      revision,
      scopeFor(database, tenantId, revision) || undefined,
    );
  const run = createDockerCommandRunner({ daemonTrust: trust, dockerBinary });
  const volumeExists = async (name: string) => {
    const result = await run(['volume', 'inspect', name]);
    if (result.code === 0) return true;
    if (/no such volume/i.test(result.stderr)) return false;
    throw new Error(`Tenant volume ${name} could not be inspected.`);
  };
  const removeVolume = async (name: string) => {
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
    database: string,
  ): DockerTenantWorkerIntegration => {
    adoptTenantVolumes(database, owner);
    return createDockerTenantWorkerIntegration({
      controlPlane: store,
      tenantVolumes: {
        expected: (tenantId, name) =>
          recordedScope(database, tenantId, revisionOf(name)) !== undefined,
        record: (tenantId, name) =>
          recordVolume(database, {
            tenantId,
            revision: revisionOf(name),
            scope: volumeApplianceId(name) ?? '',
          }),
      },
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
      applianceId: owner.ownScope,
      adoptedInstallation: owner.legacyVolumes.size > 0,
      ...(offline
        ? { healthCheckIntervalMs: 0 }
        : { trapPorts: parseTrapPorts(env.MIB_BEACON_WORKER_TRAP_PORTS) }),
    });
  };
  const host = (
    workers: TenantWorkerIntegration,
    database: string,
    owned: boolean,
    prepare?: () => Promise<void>,
  ) => {
    const nameOf = (tenantId: string, revision: number, scope?: string) =>
      deriveTenantVolumeName(
        tenantId,
        revision,
        (scope ?? scopeFor(database, tenantId, revision)) || undefined,
      );
    return createTenantDataHost({
      ...records,
      workers,
      specFor: specsOf(database),
      owned,
      prepare,
      volumeName: nameOf,
      removeVolume: (tenantId, revision, scope) => removeVolume(nameOf(tenantId, revision, scope)),
      volumeExists: (tenantId, revision, scope) => volumeExists(nameOf(tenantId, revision, scope)),
    });
  };
  return {
    kind,
    specFor: specsOf(live),
    createWorkers: async (store, masterKey) => {
      const workers = create(store, masterKey, false, live);
      await workers.reconcile();
      return workers;
    },
    maintenanceHost: (workers) => host(workers, live, false),
    // The offline command holds the installation lock, so any worker still
    // present is a leftover whose name would collide with the new one.
    offlineHost: (store, masterKey, database = live) => {
      const workers = create(store, masterKey, true, database);
      return host(workers, database, true, () => workers.removeOrphans());
    },
  };
}

const revisionOf = (volumeName: string) => Number(/-r([0-9]+)$/.exec(volumeName)?.[1] ?? 0);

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
