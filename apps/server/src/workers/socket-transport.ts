import { chmod, lstat, unlink } from 'node:fs/promises';
import net from 'node:net';

import {
  decodeWorkerMessage,
  encodeWorkerMessage,
  MAX_WORKER_FRAME_BYTES,
  MAX_WORKER_MESSAGE_BYTES,
} from './protocol';
import type {
  WorkerCancelMessage,
  WorkerEventMessage,
  WorkerFatalMessage,
  WorkerMessage,
  WorkerRequestMessage,
  WorkerResultMessage,
  WorkerSubscribeMessage,
  WorkerUnsubscribeMessage,
  WorkerHelloMessage,
} from './protocol';
import type { TenantWorkerRuntime } from './worker-main';
import type { TenantEngineTransport } from './tenant-engine-client';

const DEFAULT_HANDSHAKE_TIMEOUT_MS = 10_000;
const MAX_HANDSHAKE_TIMEOUT_MS = 120_000;
const CONNECT_RETRY_INITIAL_MS = 25;
const CONNECT_RETRY_MAX_MS = 500;

export interface WorkerSocketServerOptions {
  readonly socketPath: string;
  readonly runtime: TenantWorkerRuntime;
  readonly maxBytes?: number;
  /** Non-secret worker key announcement sent immediately after connect. */
  readonly hello?: WorkerHelloMessage;
}

export class WorkerSocketError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'WorkerSocketError';
  }
}

/** One private Unix-domain socket per worker; TCP is intentionally unsupported. */
export class WorkerSocketServer {
  private readonly socketPath: string;
  private readonly maxBytes: number;
  private readonly runtime: TenantWorkerRuntime;
  private readonly hello?: WorkerHelloMessage;
  private server: net.Server | undefined;
  private socket: net.Socket | undefined;

  constructor(options: WorkerSocketServerOptions) {
    validateSocketPath(options.socketPath);
    this.socketPath = options.socketPath;
    this.maxBytes = options.maxBytes ?? MAX_WORKER_MESSAGE_BYTES;
    if (
      !Number.isSafeInteger(this.maxBytes) ||
      this.maxBytes <= 0 ||
      this.maxBytes > MAX_WORKER_FRAME_BYTES
    )
      throw new WorkerSocketError('INVALID_LIMIT', 'Worker socket limit is invalid.');
    this.runtime = options.runtime;
    if (options.hello) {
      if (
        options.hello.tenantId !== this.runtime.tenantId ||
        options.hello.generation !== this.runtime.generation
      ) {
        throw new WorkerSocketError(
          'HELLO_CONTEXT_MISMATCH',
          'Worker hello context does not match the runtime.',
        );
      }
      this.hello = options.hello;
    }
  }

  async start(): Promise<void> {
    if (this.server) return;
    await removeStaleSocket(this.socketPath);
    this.server = net.createServer((socket) => this.accept(socket));
    await new Promise<void>((resolve, reject) => {
      this.server!.once('error', reject);
      this.server!.listen(this.socketPath, () => resolve());
    });
    // Group access lets a control plane that shares the IPC group connect; the directory
    // that holds the socket is never world accessible.
    await chmod(this.socketPath, 0o660);
  }

  async stop(): Promise<void> {
    this.socket?.destroy();
    this.socket = undefined;
    const server = this.server;
    this.server = undefined;
    if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
    try {
      await unlink(this.socketPath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  }

  private accept(socket: net.Socket): void {
    if (this.socket) this.socket.destroy();
    this.socket = socket;
    socket.setNoDelay(true);
    // Results are sent from the receive call below. The emitter is reserved
    // for asynchronous events, avoiding duplicate result/ready frames.
    this.runtime.setEmitter((message) => {
      if (message.type !== 'event' || socket.destroyed) return;
      writeFrame(socket, message, this.maxBytes);
    });
    if (this.hello) writeFrame(socket, this.hello, this.maxBytes);
    let processing = Promise.resolve();
    const process = async (raw: string) => {
      const messages = await this.runtime.receiveRaw(raw, this.maxBytes);
      for (const message of messages) {
        if (socket.destroyed) return;
        try {
          writeFrame(socket, message, this.maxBytes);
        } catch {
          // Answer the request instead of leaving its caller waiting forever.
          if (message.type !== 'result') throw new Error('Worker frame could not be written.');
          writeFrame(
            socket,
            {
              ...message,
              ok: false,
              result: undefined,
              error: { code: 'RESULT_TOO_LARGE', message: 'The worker result is too large.' },
            },
            this.maxBytes,
          );
        }
      }
    };
    const frames = new FrameReader(this.maxBytes);
    let rejected = false;
    socket.on('data', (chunk: Buffer) => {
      if (rejected) return;
      const lines = frames.push(chunk);
      if (!lines) {
        rejected = true;
        this.writeFatal(socket, 'MESSAGE_TOO_LARGE');
        socket.end();
        return;
      }
      for (const raw of lines) {
        // Requests run concurrently so a slow operation never blocks cancel or other calls.
        // Lifecycle and subscription frames keep their order.
        if (raw.startsWith(REQUEST_FRAME_PREFIX)) {
          void processing.then(() => process(raw)).catch(() => socket.destroy());
        } else {
          processing = processing
            .then(() => process(raw))
            .catch(() => {
              socket.destroy();
            });
        }
      }
    });
    socket.on('error', () => socket.destroy());
    socket.on('close', () => {
      if (this.socket === socket) {
        this.socket = undefined;
        this.runtime.setEmitter(undefined);
      }
    });
  }

  private writeFatal(socket: net.Socket, code: string): void {
    const fatal: WorkerFatalMessage = {
      protocolVersion: 1,
      type: 'fatal',
      tenantId: this.runtime.tenantId,
      generation: this.runtime.generation,
      code,
      message: 'Worker socket frame rejected; details are intentionally redacted.',
    };
    writeFrame(socket, fatal, this.maxBytes);
  }
}

export interface WorkerSocketClientOptions {
  readonly socketPath: string;
  readonly maxBytes?: number;
  readonly onHello?: (message: WorkerHelloMessage) => void;
}

/** Typed client used only by the supervisor's private worker connection. */
export class SocketTenantEngineTransport implements TenantEngineTransport {
  private readonly socketPath: string;
  private readonly maxBytes: number;
  private socket: net.Socket | undefined;
  private frames: FrameReader;
  private closedByOwner = false;
  private readonly disconnectListeners = new Set<() => void>();
  private connecting: Promise<void> | undefined;
  private readonly pending = new Map<
    string,
    { resolve: (result: WorkerResultMessage) => void; reject: (error: Error) => void }
  >();
  private readonly listeners = new Map<string, (event: WorkerEventMessage) => void>();
  private hello: WorkerHelloMessage | undefined;
  private helloWaiter: Promise<WorkerHelloMessage> | undefined;
  private resolveHello: ((message: WorkerHelloMessage) => void) | undefined;
  private rejectHello: ((error: Error) => void) | undefined;
  private ready = false;
  private readyWaiter: Promise<void> | undefined;
  private resolveReady: (() => void) | undefined;
  private rejectReady: ((error: Error) => void) | undefined;

  constructor(options: WorkerSocketClientOptions) {
    validateSocketPath(options.socketPath);
    this.socketPath = options.socketPath;
    this.maxBytes = options.maxBytes ?? MAX_WORKER_MESSAGE_BYTES;
    this.onHello = options.onHello;
    if (
      !Number.isSafeInteger(this.maxBytes) ||
      this.maxBytes <= 0 ||
      this.maxBytes > MAX_WORKER_FRAME_BYTES
    )
      throw new WorkerSocketError('INVALID_LIMIT', 'Worker socket limit is invalid.');
    this.frames = new FrameReader(this.maxBytes);
  }

  /** Notified when an established worker connection is lost, not on `close()`. */
  onDisconnect(listener: () => void): () => void {
    this.disconnectListeners.add(listener);
    return () => this.disconnectListeners.delete(listener);
  }

  private readonly onHello?: (message: WorkerHelloMessage) => void;

  async waitForHello(timeoutMs = DEFAULT_HANDSHAKE_TIMEOUT_MS): Promise<WorkerHelloMessage> {
    if (this.hello) return this.hello;
    validateHandshakeTimeout(timeoutMs);
    const deadline = Date.now() + timeoutMs;
    await this.connectBefore(deadline, 'Worker hello connection timed out.');
    if (this.hello) return this.hello;
    this.helloWaiter ??= new Promise<WorkerHelloMessage>((resolve, reject) => {
      this.resolveHello = resolve;
      this.rejectHello = reject;
    });
    return withTimeout(this.helloWaiter, timeoutMs, 'Worker hello timed out.');
  }

  async waitForReady(timeoutMs = DEFAULT_HANDSHAKE_TIMEOUT_MS): Promise<void> {
    if (this.ready) return;
    validateHandshakeTimeout(timeoutMs);
    await this.connectBefore(Date.now() + timeoutMs, 'Worker ready connection timed out.');
    if (this.ready) return;
    this.readyWaiter ??= new Promise<void>((resolve, reject) => {
      this.resolveReady = resolve;
      this.rejectReady = reject;
    });
    return withTimeout(this.readyWaiter, timeoutMs, 'Worker ready timed out.');
  }

  /** Retries with backoff while a starting worker has not created its socket yet. */
  private async connectBefore(deadline: number, message: string): Promise<void> {
    let delay = CONNECT_RETRY_INITIAL_MS;
    for (;;) {
      const remaining = deadline - Date.now();
      if (remaining <= 0) throw new WorkerSocketError('HANDSHAKE_TIMEOUT', message);
      try {
        await withTimeout(this.connect(), remaining, message);
        return;
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        // EACCES: the worker has bound its socket but not yet opened it to the shared group.
        if (this.closedByOwner || !['ENOENT', 'ECONNREFUSED', 'EACCES'].includes(code ?? ''))
          throw error;
        if (deadline - Date.now() <= delay) throw error;
        await new Promise((resolve) => setTimeout(resolve, delay));
        delay = Math.min(delay * 2, CONNECT_RETRY_MAX_MS);
      }
    }
  }

  async connect(): Promise<void> {
    if (this.socket && !this.socket.destroyed) return;
    if (this.connecting) return this.connecting;
    this.connecting = new Promise<void>((resolve, reject) => {
      const socket = net.createConnection(this.socketPath);
      const fail = (error: Error) => {
        this.rejectAll(error);
        this.rejectWaiters(error);
        reject(error);
      };
      socket.once('connect', () => {
        this.socket = socket;
        socket.setNoDelay(true);
        socket.on('data', (chunk: Buffer) => this.read(chunk));
        socket.on('error', (error) => {
          this.rejectAll(error);
          this.rejectWaiters(error);
        });
        socket.on('close', () => {
          if (this.socket === socket) this.socket = undefined;
          const error = new WorkerSocketError('DISCONNECTED', 'Worker socket disconnected.');
          this.rejectAll(error);
          this.rejectWaiters(error);
          if (!this.closedByOwner) for (const listener of this.disconnectListeners) listener();
        });
        resolve();
      });
      socket.once('error', fail);
    }).finally(() => {
      this.connecting = undefined;
    });
    return this.connecting;
  }

  async bootstrap(
    message: WorkerMessage,
    timeoutMs = DEFAULT_HANDSHAKE_TIMEOUT_MS,
  ): Promise<readonly WorkerMessage[]> {
    await this.connect();
    return this.sendFrame(message, timeoutMs);
  }

  async request(message: WorkerRequestMessage): Promise<WorkerResultMessage> {
    await this.connect();
    return new Promise<WorkerResultMessage>((resolve, reject) => {
      this.pending.set(message.requestId, { resolve, reject });
      try {
        writeFrame(this.socket!, message, this.maxBytes);
      } catch (error) {
        this.pending.delete(message.requestId);
        reject(error as Error);
      }
    });
  }

  cancel(message: WorkerRequestMessage): void {
    if (!this.socket || this.socket.destroyed) return;
    const cancel: WorkerCancelMessage = {
      protocolVersion: message.protocolVersion,
      type: 'cancel',
      tenantId: message.tenantId,
      generation: message.generation,
      requestId: message.requestId,
    };
    writeFrame(this.socket, cancel, this.maxBytes);
  }

  async subscribe(
    message: WorkerSubscribeMessage,
    onEvent: (event: WorkerEventMessage) => void,
  ): Promise<void> {
    await this.connect();
    this.listeners.set(message.subscriptionId, onEvent);
    writeFrame(this.socket!, message, this.maxBytes);
  }

  async unsubscribe(message: WorkerUnsubscribeMessage): Promise<void> {
    this.listeners.delete(message.subscriptionId);
    if (this.socket && !this.socket.destroyed) writeFrame(this.socket, message, this.maxBytes);
  }

  close(): void {
    this.closedByOwner = true;
    this.socket?.destroy();
    this.socket = undefined;
    const error = new WorkerSocketError('CLOSED', 'Worker socket client was closed.');
    this.rejectAll(error);
    this.rejectWaiters(error);
  }

  private async sendFrame(
    message: WorkerMessage,
    timeoutMs = DEFAULT_HANDSHAKE_TIMEOUT_MS,
  ): Promise<readonly WorkerMessage[]> {
    if (message.type === 'request') return [await this.request(message)];
    writeFrame(this.socket!, message, this.maxBytes);
    if (message.type === 'bootstrap') await this.waitForReady(timeoutMs);
    return [];
  }

  private read(chunk: Buffer): void {
    const lines = this.frames.push(chunk);
    if (!lines) {
      this.socket?.destroy();
      return;
    }
    for (const raw of lines) {
      try {
        const message = decodeWorkerMessage(raw, this.maxBytes);
        if (message.type === 'hello') {
          this.hello = message;
          this.resolveHello?.(message);
          this.resolveHello = undefined;
          this.rejectHello = undefined;
          this.onHello?.(message);
        } else if (message.type === 'ready') {
          this.ready = true;
          this.resolveReady?.();
          this.resolveReady = undefined;
          this.rejectReady = undefined;
        } else if (message.type === 'result') {
          const pending = this.pending.get(message.requestId);
          if (pending) {
            this.pending.delete(message.requestId);
            pending.resolve(message);
          }
        } else if (message.type === 'event') this.listeners.get(message.subscriptionId)?.(message);
        else if (message.type === 'fatal') {
          const error = new WorkerSocketError(message.code, message.message);
          this.rejectAll(error);
          this.rejectWaiters(error);
        }
      } catch (error) {
        const typedError = error as Error;
        this.rejectAll(typedError);
        this.rejectWaiters(typedError);
      }
    }
  }

  private rejectAll(error: Error): void {
    for (const pending of this.pending.values()) pending.reject(error);
    this.pending.clear();
  }

  private rejectWaiters(error: Error): void {
    // A waiter may have no consumer left (its caller timed out); never let it crash the process.
    this.helloWaiter?.catch(() => undefined);
    this.readyWaiter?.catch(() => undefined);
    this.helloWaiter = undefined;
    this.readyWaiter = undefined;
    this.rejectHello?.(error);
    this.rejectReady?.(error);
    this.rejectHello = undefined;
    this.rejectReady = undefined;
    this.resolveHello = undefined;
    this.resolveReady = undefined;
  }
}

// `encodeWorkerMessage` preserves the key order used by every request producer.
const REQUEST_FRAME_PREFIX = '{"protocolVersion":1,"type":"request"';

/** Splits newline-delimited frames without re-copying a large frame per chunk. */
class FrameReader {
  private chunks: Buffer[] = [];
  private size = 0;

  constructor(private readonly maxBytes: number) {}

  /** Returns complete frames, or null when the size limit was exceeded. */
  push(chunk: Buffer): string[] | null {
    const lines: string[] = [];
    let start = 0;
    let newline = chunk.indexOf(0x0a);
    while (newline >= 0) {
      this.chunks.push(chunk.subarray(start, newline));
      const frame = Buffer.concat(this.chunks);
      this.chunks = [];
      this.size = 0;
      if (frame.byteLength > this.maxBytes) return null;
      if (frame.byteLength > 0) lines.push(frame.toString('utf8'));
      start = newline + 1;
      newline = chunk.indexOf(0x0a, start);
    }
    if (start < chunk.byteLength) {
      this.chunks.push(chunk.subarray(start));
      this.size += chunk.byteLength - start;
    }
    return this.size > this.maxBytes ? null : lines;
  }
}

function writeFrame(socket: net.Socket, message: WorkerMessage, maxBytes: number): void {
  const encoded = encodeWorkerMessage(message, maxBytes);
  socket.write(`${encoded}\n`);
}

function validateSocketPath(socketPath: string): void {
  if (
    typeof socketPath !== 'string' ||
    !socketPath.startsWith('/') ||
    socketPath.includes('\0') ||
    socketPath.endsWith('/')
  )
    throw new WorkerSocketError(
      'INVALID_SOCKET_PATH',
      'Worker IPC socket path must be an absolute non-directory path.',
    );
}

function validateHandshakeTimeout(timeoutMs: number): void {
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0 || timeoutMs > MAX_HANDSHAKE_TIMEOUT_MS) {
    throw new WorkerSocketError('INVALID_TIMEOUT', 'Worker handshake timeout is invalid.');
  }
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new WorkerSocketError('HANDSHAKE_TIMEOUT', message)),
          timeoutMs,
        );
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

async function removeStaleSocket(socketPath: string): Promise<void> {
  try {
    const stats = await lstat(socketPath);
    if (!stats.isSocket())
      throw new WorkerSocketError(
        'SOCKET_PATH_OCCUPIED',
        'Worker IPC socket path is occupied by a non-socket path.',
      );
    await unlink(socketPath);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
}
