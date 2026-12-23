import type { RuntimeTransportHost, Transport, SecretStore } from '../types';
import { nodeUdpFactory } from './udp';
import { nodeTcpFactory } from './tcp';
import { nodeCrypto } from './crypto';
import { createNodeFileStore } from './files';
import { nodeStorageFactory } from './storage';
import { createInMemorySecretStore } from './secrets';
import { nodeHttpClient } from './http';
import { nodeCommandRunner } from './commands';
import { createNodeEmailClient } from './email';
import { createNodeSshFileClient } from './ssh';
import { createDestinationGuard } from './destinations';
import { createGuardedClients } from './guarded';

export { createDestinationGuard, DestinationRefusedError, parseNetwork } from './destinations';
export { nodeUdpFactory } from './udp';
export { nodeTcpFactory } from './tcp';
export { nodeCrypto } from './crypto';
export { createNodeFileStore } from './files';
export { nodeStorageFactory } from './storage';
export { createInMemorySecretStore, createPersistentSecretStore } from './secrets';
export type { SecretCodec, PersistentSecretStoreOptions } from './secrets';
export { nodeHttpClient } from './http';
export { nodeCommandRunner } from './commands';
export { createNodeEmailClient } from './email';
export { createNodeSshFileClient } from './ssh';

export interface NodeTransportOptions {
  /** Runtime host that owns this transport. */
  host: RuntimeTransportHost;
  dataDir?: string;
  /** Host-injected encrypting secret store (Electron safeStorage). */
  secrets?: SecretStore;
}

export function createNodeTransport(opts: NodeTransportOptions): Transport {
  const secrets = opts.secrets ?? createInMemorySecretStore();
  const base: Transport = {
    udp: nodeUdpFactory,
    tcp: nodeTcpFactory,
    crypto: nodeCrypto,
    files: createNodeFileStore(opts.dataDir),
    storage: nodeStorageFactory,
    secrets,
    http: nodeHttpClient,
    commands: nodeCommandRunner,
    email: createNodeEmailClient(),
    ssh: createNodeSshFileClient({ secrets }),
    platform: 'node',
    host: opts.host,
    hostOs: process.platform,
  };
  // An appliance connects for people who do not own its network; other hosts for their user.
  if (opts.host !== 'appliance') return base;
  const guard = createDestinationGuard();
  return { ...base, ...createGuardedClients(guard, secrets), destinations: guard };
}
