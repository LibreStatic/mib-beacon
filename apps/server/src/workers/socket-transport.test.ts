import { chmod, lstat, mkdtemp, writeFile } from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  decodeWorkerMessage,
  encodeWorkerMessage,
  MAX_WORKER_MESSAGE_BYTES,
  type WorkerMessage,
} from './protocol';
import {
  SocketTenantEngineTransport,
  WorkerSocketError,
  WorkerSocketServer,
} from './socket-transport';
import {
  createWorkerBootstrap,
  createWorkerHandshakeSession,
  openWorkerBootstrap,
} from './worker-handshake';
import { TenantWorkerRuntime, type TenantWorkerEngine } from './worker-main';

const tenantId = '00000000-0000-4000-8000-000000000001';

class Engine implements TenantWorkerEngine {
  async dispatch(
    method:
      | 'health.get'
      | 'mibs.list'
      | 'mibs.search'
      | 'resolver.resolve'
      | 'automation.run'
      | 'tools.run',
  ): Promise<unknown> {
    return { method };
  }
  async close(): Promise<void> {}
}

async function serverAt() {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'mibbeacon-ipc-'));
  const socketPath = path.join(directory, 'worker.sock');
  const runtime = new TenantWorkerRuntime({
    tenantId,
    generation: 1,
    authenticateBootstrap: () => Buffer.alloc(32, 3),
    createEngine: () => new Engine(),
  });
  const server = new WorkerSocketServer({ socketPath, runtime });
  await server.start();
  return { server, socketPath };
}

function send(socket: net.Socket, message: WorkerMessage): void {
  socket.write(`${encodeWorkerMessage(message)}\n`);
}

describe('private worker socket transport', () => {
  it('accepts authenticated bootstrap and returns a correlated request result', async () => {
    const { server, socketPath } = await serverAt();
    const socket = net.createConnection(socketPath);
    const frames: WorkerMessage[] = [];
    let buffer = '';
    socket.on('data', (chunk: Buffer) => {
      buffer += chunk.toString('utf8');
      for (const line of buffer.split('\n').slice(0, -1)) frames.push(decodeWorkerMessage(line));
      buffer = buffer.slice(buffer.lastIndexOf('\n') + 1);
    });
    await new Promise<void>((resolve) => socket.once('connect', () => resolve()));
    send(socket, {
      protocolVersion: 1,
      type: 'bootstrap',
      tenantId,
      generation: 1,
      challenge: 'challenge',
      keyEnvelope: 'sealed',
    });
    send(socket, {
      protocolVersion: 1,
      type: 'request',
      tenantId,
      generation: 1,
      requestId: 'req-1',
      method: 'health.get',
      args: [],
    });
    await new Promise<void>((resolve) => setTimeout(resolve, 30));
    expect(frames).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: 'ready', tenantId, generation: 1 }),
        expect.objectContaining({ type: 'result', requestId: 'req-1', ok: true }),
      ]),
    );
    expect((await lstat(socketPath)).mode & 0o777).toBe(0o660);
    socket.destroy();
    await server.stop();
  });

  it('rejects occupied non-socket paths and oversized frames without exposing details', async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), 'mibbeacon-ipc-'));
    const socketPath = path.join(directory, 'occupied');
    await writeFile(socketPath, 'not a socket');
    const runtime = new TenantWorkerRuntime({
      tenantId,
      generation: 1,
      authenticateBootstrap: () => Buffer.alloc(32),
      createEngine: () => new Engine(),
    });
    await expect(new WorkerSocketServer({ socketPath, runtime }).start()).rejects.toThrowError(
      WorkerSocketError,
    );

    const running = await serverAt();
    const socket = net.createConnection(running.socketPath);
    let response = '';
    socket.on('data', (chunk: Buffer) => {
      response += chunk.toString('utf8');
    });
    await new Promise<void>((resolve) => socket.once('connect', () => resolve()));
    socket.write(`${'x'.repeat(MAX_WORKER_MESSAGE_BYTES + 2)}\n`);
    await new Promise<void>((resolve) => setTimeout(resolve, 30));
    expect(response).toMatch(/fatal|MESSAGE_TOO_LARGE/i);
    expect(response).not.toMatch(/password|secret|token|control\.db/i);
    socket.destroy();
    await running.server.stop();
  });

  it.skipIf(process.getuid?.() === 0)(
    'waits for a socket that exists but is not open to this user yet',
    async () => {
      const directory = await mkdtemp(path.join(os.tmpdir(), 'mibbeacon-ipc-'));
      const socketPath = path.join(directory, 'worker.sock');
      const server = net.createServer();
      await new Promise<void>((resolve) => server.listen(socketPath, resolve));
      await chmod(socketPath, 0o400);
      const client = new SocketTenantEngineTransport({ socketPath });
      const connected = new Promise<void>((resolve) => server.once('connection', () => resolve()));
      const hello = client.waitForHello(5_000).catch((error: WorkerSocketError) => error.code);
      await new Promise((resolve) => setTimeout(resolve, 100));
      await chmod(socketPath, 0o660);
      expect(await Promise.race([connected.then(() => 'connected'), hello])).toBe('connected');
      client.close();
      server.close();
    },
  );

  it('rejects relative and directory-like socket paths', async () => {
    const runtime = new TenantWorkerRuntime({
      tenantId,
      generation: 1,
      authenticateBootstrap: () => Buffer.alloc(32),
      createEngine: () => new Engine(),
    });
    expect(() => new WorkerSocketServer({ socketPath: 'worker.sock', runtime })).toThrowError(
      /absolute/i,
    );
    expect(() => new WorkerSocketServer({ socketPath: '/tmp/', runtime })).toThrowError(
      /non-directory/i,
    );
  });

  it('announces a worker public key before the supervisor bootstraps it', async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), 'mibbeacon-ipc-'));
    const socketPath = path.join(directory, 'worker.sock');
    const session = createWorkerHandshakeSession({
      tenantId,
      generation: 2,
      challenge: 'H'.repeat(32),
    });
    const runtime = new TenantWorkerRuntime({
      tenantId,
      generation: 2,
      authenticateBootstrap: (message) => openWorkerBootstrap(session, message),
      createEngine: () => new Engine(),
    });
    const server = new WorkerSocketServer({
      socketPath,
      runtime,
      hello: {
        protocolVersion: 1,
        type: 'hello',
        tenantId,
        generation: 2,
        challenge: session.challenge,
        workerPublicKey: session.workerPublicKey,
      },
    });
    await server.start();
    const client = new SocketTenantEngineTransport({ socketPath });
    try {
      const hello = await client.waitForHello();
      expect(hello.workerPublicKey).toBe(session.workerPublicKey);
      const bootstrap = createWorkerBootstrap(hello, Buffer.alloc(32, 5));
      const frames = await client.bootstrap(bootstrap);
      expect(frames).toEqual([]);
    } finally {
      client.close();
      await server.stop();
    }
  });
});
