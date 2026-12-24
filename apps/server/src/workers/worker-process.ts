import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createEngine, holdStoredRuns, prepareStoredDatabase } from '@mibbeacon/core';
import { dispatchEngineCall, ENGINE_EVENT_CHANNELS } from '@mibbeacon/core/bridge';
import {
  createNodeTransport,
  createPersistentSecretStore,
  nodeStorageFactory,
  type SecretCodec,
} from '@mibbeacon/transport/node';

import {
  createWorkerHandshakeSession,
  openWorkerBootstrap,
  type WorkerHandshakeSession,
} from './worker-handshake';
import { WorkerSocketServer } from './socket-transport';
import { TenantWorkerRuntime, type TenantWorkerEngine } from './worker-main';
import { MAX_WORKER_FRAME_BYTES, type WorkerHelloMessage } from './protocol';
import {
  assertSupportedEngineSchema,
  beginTenantRestore,
  commitTenantRestore,
  createTenantSnapshot,
  readEngineSchema,
  readSnapshotChunk,
  releaseTenantSnapshot,
  writeTenantRestoreChunk,
} from './worker-checkpoint';

const WORKER_RUN = 'true';
const WORKER_SOCKET_ROOT = '/run/mibbeacon/';
const DEFAULT_SOCKET_PATH = `${WORKER_SOCKET_ROOT}worker.sock`;
const TENANT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_SOCKET_PATH_BYTES = 256;

export interface WorkerProcessOptions {
  readonly tenantId: string;
  readonly generation: number;
  readonly socketPath?: string;
  readonly createEngine?: (context: {
    tenantId: string;
    generation: number;
    tenantKey: Uint8Array;
  }) => Promise<TenantWorkerEngine> | TenantWorkerEngine;
}

export interface TenantWorkerProcess {
  readonly session: WorkerHandshakeSession;
  readonly runtime: TenantWorkerRuntime;
  readonly socketServer: WorkerSocketServer;
  start(): Promise<void>;
  stop(): Promise<void>;
}

/**
 * Composes the worker-side handshake, engine, and private Unix socket. The
 * supervisor still owns the tenant key and must bootstrap this process before
 * any engine method or tenant storage is reachable.
 */
export function createTenantWorkerProcess(options: WorkerProcessOptions): TenantWorkerProcess {
  validateWorkerContext(options.tenantId, options.generation);
  const socketPath = options.socketPath ?? DEFAULT_SOCKET_PATH;
  validateSocketPath(socketPath);
  const session = createWorkerHandshakeSession({
    tenantId: options.tenantId.toLowerCase(),
    generation: options.generation,
  });
  const runtime = new TenantWorkerRuntime({
    tenantId: session.tenantId,
    generation: session.generation,
    authenticateBootstrap: (message) => openWorkerBootstrap(session, message),
    createEngine: options.createEngine ?? createDefaultTenantEngine,
  });
  const hello: WorkerHelloMessage = {
    protocolVersion: 1,
    type: 'hello',
    tenantId: session.tenantId,
    generation: session.generation,
    challenge: session.challenge,
    workerPublicKey: session.workerPublicKey,
  };
  const socketServer = new WorkerSocketServer({
    socketPath,
    runtime,
    hello,
    maxBytes: MAX_WORKER_FRAME_BYTES,
  });
  return {
    session,
    runtime,
    socketServer,
    start: () => socketServer.start(),
    stop: async () => {
      if (runtime.isAuthenticated) {
        await runtime.receive({
          protocolVersion: 1,
          type: 'shutdown',
          tenantId: session.tenantId,
          generation: session.generation,
          reason: 'worker process shutdown',
        });
      }
      await socketServer.stop();
    },
  };
}

/** Entrypoint used by the bundled worker image; invalid configuration fails closed. */
export async function runWorkerProcessFromEnvironment(
  environment: NodeJS.ProcessEnv = process.env,
): Promise<void> {
  if (environment.MIB_BEACON_WORKER_RUN !== WORKER_RUN)
    throw new WorkerProcessError('WORKER_DISABLED', 'Worker execution is not explicitly enabled.');
  const tenantId = environment.MIB_BEACON_WORKER_TENANT_ID;
  const generation = parseGeneration(environment.MIB_BEACON_WORKER_GENERATION);
  const socketPath = environment.MIB_BEACON_WORKER_SOCKET_PATH ?? DEFAULT_SOCKET_PATH;
  if (!tenantId || generation === undefined) {
    throw new WorkerProcessError('WORKER_CONFIG', 'Worker tenant configuration is incomplete.');
  }
  const worker = createTenantWorkerProcess({ tenantId, generation, socketPath });
  await worker.start();
  await new Promise<void>((resolve) => {
    const shutdown = () => {
      process.off('SIGINT', shutdown);
      process.off('SIGTERM', shutdown);
      void worker.stop().finally(resolve);
    };
    process.once('SIGINT', shutdown);
    process.once('SIGTERM', shutdown);
  });
}

export class WorkerProcessError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'WorkerProcessError';
  }
}

function createDefaultTenantEngine(context: {
  tenantId: string;
  generation: number;
  tenantKey: Uint8Array;
}): TenantWorkerEngine {
  return createTenantEngine('/tenant', context.tenantKey);
}

/** The engine for one tenant, with all of its state under `dataDir`. */
export function createTenantEngine(dataDir: string, tenantKey: Uint8Array): TenantWorkerEngine {
  const codec = createTenantKeyCodec(tenantKey);
  const secrets = createPersistentSecretStore({
    filePath: `${dataDir}/credentials.json`,
    codec,
  });
  let opened: ReturnType<typeof createEngine> | undefined;
  let restoring = false;
  // Opened on first use: opening migrates the database, and a backup must not.
  const engine = () => {
    if (restoring) throw new Error('This tenant volume is being restored.');
    if (!opened) {
      assertSupportedEngineSchema(`${dataDir}/mibbeacon.db`);
      opened = createEngine(createNodeTransport({ host: 'appliance', dataDir, secrets }), {
        dbPath: `${dataDir}/mibbeacon.db`,
        automation: { enabled: true },
      });
    }
    return opened;
  };
  const calls = new Set<Promise<unknown>>();
  let quiesced: Promise<void> | undefined;

  /** Holds new engine calls and waits for running ones, so the snapshot is consistent. */
  async function snapshot(deadlineMs: number) {
    if (quiesced) throw new Error('A tenant checkpoint is already running.');
    let resume!: () => void;
    quiesced = new Promise<void>((resolve) => (resume = resolve));
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error('Tenant checkpoint timed out waiting for running operations.')),
          deadlineMs,
        );
      });
      await Promise.race([Promise.allSettled([...calls]), timeout]);
      return await createTenantSnapshot(dataDir);
    } finally {
      clearTimeout(timer);
      quiesced = undefined;
      resume();
    }
  }

  async function engineCall(method: string, args: unknown[]) {
    while (quiesced) await quiesced;
    const call = Promise.resolve(dispatchEngineCall(engine(), method, args));
    calls.add(call);
    try {
      return await call;
    } finally {
      calls.delete(call);
    }
  }

  async function maintenance(operation: string, input: Record<string, unknown>) {
    switch (operation) {
      case 'snapshot':
        return snapshot(Math.min(Math.max(Number(input.deadlineMs) || 0, 1), 10 * 60_000));
      case 'read':
        return readSnapshotChunk(dataDir, input.path, input.offset);
      case 'release':
        await releaseTenantSnapshot(dataDir);
        return {};
      case 'restore-begin':
        restoring = true;
        await opened?.system.shutdown();
        opened = undefined;
        await beginTenantRestore(dataDir);
        return {};
      case 'restore-write':
        await writeTenantRestoreChunk(dataDir, input.path, input.offset, input.data);
        return {};
      case 'restore-commit':
        await commitTenantRestore(dataDir, input.files);
        restoring = false;
        return {};
      case 'hold-queue':
        return { held: holdStoredRuns(nodeStorageFactory, `${dataDir}/mibbeacon.db`) };
      case 'verify':
        // Migrates, then proves that this key still opens every stored credential. Never
        // with an engine: its scheduler would carry out the queued actions of this copy.
        assertSupportedEngineSchema(`${dataDir}/mibbeacon.db`);
        prepareStoredDatabase(nodeStorageFactory, `${dataDir}/mibbeacon.db`, {
          holdQueuedRuns: input.holdQueuedRuns === true,
        });
        return {
          engineSchema: readEngineSchema(`${dataDir}/mibbeacon.db`),
          secrets: await verifyTenantSecrets(`${dataDir}/credentials.json`, codec),
        };
      default:
        throw new Error('Unknown maintenance operation.');
    }
  }

  return {
    subscribe: (channel, listener) => {
      // One 'engine' subscription carries every engine event; the event names its channel.
      if (channel !== 'engine') return;
      const cleanups = ENGINE_EVENT_CHANNELS.map((name) =>
        engine().events.subscribe(name, listener),
      );
      return () => {
        for (const cleanup of cleanups) cleanup();
      };
    },
    dispatch: async (method, args, _signal) => {
      switch (method) {
        case 'engine.call':
          return engineCall(String(args[0]), Array.isArray(args[1]) ? (args[1] as unknown[]) : []);
        case 'maintenance':
          return maintenance(String(args[0]), (args[1] ?? {}) as Record<string, unknown>);
        case 'health.get':
          return { ...(await engine().system.info()), rssBytes: process.memoryUsage().rss };
        case 'mibs.list':
          return engine().mibs.list();
        case 'mibs.search':
          return engine().mibs.search(
            String(args[0] ?? ''),
            typeof args[1] === 'number' ? args[1] : undefined,
          );
        case 'resolver.resolve':
          return engine().resolver.resolveModules(
            Array.isArray(args[0]) ? args[0].map(String) : [],
            args[1] as never,
          );
        case 'automation.run':
          return engine().automation.preview(args[0] as never);
        case 'tools.run':
          throw new Error('Generic tool dispatch is not available through the worker contract.');
      }
    },
    close: async () => {
      try {
        await opened?.system.shutdown();
      } finally {
        codec.destroy();
      }
    },
  };
}

async function verifyTenantSecrets(filePath: string, codec: SecretCodec): Promise<number> {
  let text: string;
  try {
    text = await readFile(filePath, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return 0;
    throw error;
  }
  if (!text.trim()) return 0;
  const values = Object.values(JSON.parse(text) as Record<string, string>);
  for (const value of values) codec.decrypt(value);
  return values.length;
}

export function createTenantKeyCodec(tenantKey: Uint8Array): SecretCodec & { destroy(): void } {
  if (!(tenantKey instanceof Uint8Array) || tenantKey.byteLength !== 32)
    throw new WorkerProcessError('INVALID_KEY', 'Tenant key must be exactly 32 bytes.');
  const key = Buffer.from(tenantKey);
  let destroyed = false;
  return {
    encrypt(plaintext) {
      if (destroyed) throw new WorkerProcessError('KEY_CLOSED', 'Tenant key codec is closed.');
      const nonce = randomBytes(12);
      try {
        const cipher = createCipheriv('aes-256-gcm', key, nonce);
        const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
        return `v1:${nonce.toString('base64url')}:${ciphertext.toString('base64url')}:${cipher.getAuthTag().toString('base64url')}`;
      } finally {
        nonce.fill(0);
      }
    },
    decrypt(value) {
      if (destroyed) throw new WorkerProcessError('KEY_CLOSED', 'Tenant key codec is closed.');
      const parts = value.split(':');
      if (parts.length !== 4 || parts[0] !== 'v1')
        throw new WorkerProcessError('INVALID_SECRET', 'Encrypted tenant secret is invalid.');
      const nonce = decodePart(parts[1]!, 12);
      const ciphertext = decodePart(parts[2]!, undefined);
      const tag = decodePart(parts[3]!, 16);
      try {
        const decipher = createDecipheriv('aes-256-gcm', key, nonce);
        decipher.setAuthTag(tag);
        return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
      } catch {
        throw new WorkerProcessError('INVALID_SECRET', 'Encrypted tenant secret is invalid.');
      } finally {
        nonce.fill(0);
        ciphertext.fill(0);
        tag.fill(0);
      }
    },
    isEncrypted: () => !destroyed,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      key.fill(0);
    },
  };
}

function validateWorkerContext(tenantId: string, generation: number): void {
  if (!TENANT_ID.test(tenantId) || tenantId !== tenantId.toLowerCase())
    throw new WorkerProcessError('WORKER_CONFIG', 'Worker tenant ID is invalid.');
  if (!Number.isSafeInteger(generation) || generation <= 0)
    throw new WorkerProcessError('WORKER_CONFIG', 'Worker generation is invalid.');
}

function parseGeneration(value: string | undefined): number | undefined {
  if (!value || !/^[1-9][0-9]*$/.test(value)) return undefined;
  const generation = Number(value);
  return Number.isSafeInteger(generation) ? generation : undefined;
}

function validateSocketPath(socketPath: string): void {
  if (
    !socketPath.startsWith(WORKER_SOCKET_ROOT) ||
    socketPath.includes('\0') ||
    socketPath.endsWith('/') ||
    Buffer.byteLength(socketPath) > MAX_SOCKET_PATH_BYTES
  ) {
    throw new WorkerProcessError(
      'WORKER_CONFIG',
      'Worker socket path must be a bounded private runtime path.',
    );
  }
}

function decodePart(value: string, expectedBytes: number | undefined): Buffer {
  if (!/^[A-Za-z0-9_-]+$/.test(value))
    throw new WorkerProcessError('INVALID_SECRET', 'Encrypted tenant secret is invalid.');
  const decoded = Buffer.from(value, 'base64url');
  if (expectedBytes !== undefined && decoded.byteLength !== expectedBytes)
    throw new WorkerProcessError('INVALID_SECRET', 'Encrypted tenant secret is invalid.');
  if (decoded.toString('base64url') !== value)
    throw new WorkerProcessError('INVALID_SECRET', 'Encrypted tenant secret is invalid.');
  return decoded;
}
