import { chmod, lstat, unlink } from 'node:fs/promises';
import net from 'node:net';

import { decodeWorkerMessage, encodeWorkerMessage, MAX_WORKER_MESSAGE_BYTES } from './protocol';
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
      this.maxBytes > MAX_WORKER_MESSAGE_BYTES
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
    await chmod(this.socketPath, 0o600);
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
    let buffer = Buffer.alloc(0);
    let processing = Promise.resolve();
    socket.on('data', (chunk: Buffer) => {
      buffer = Buffer.concat([buffer, chunk]);
      if (buffer.byteLength > this.maxBytes + 1) {
        this.writeFatal(socket, 'MESSAGE_TOO_LARGE');
        socket.end();
        return;
      }
      let newline = buffer.indexOf(0x0a);
      while (newline >= 0) {
        const frame = buffer.subarray(0, newline);
        buffer = buffer.subarray(newline + 1);
        if (frame.byteLength > 0) {
          const raw = frame.toString('utf8');
          processing = processing.then(async () => {
            const messages = await this.runtime.receiveRaw(raw);
            for (const message of messages)
              if (!socket.destroyed) writeFrame(socket, message, this.maxBytes);
          });
        }
        newline = buffer.indexOf(0x0a);
      }
    });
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
  private buffer = Buffer.alloc(0);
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
      this.maxBytes > MAX_WORKER_MESSAGE_BYTES
    )
      throw new WorkerSocketError('INVALID_LIMIT', 'Worker socket limit is invalid.');
  }

  private readonly onHello?: (message: WorkerHelloMessage) => void;

  async waitForHello(timeoutMs = DEFAULT_HANDSHAKE_TIMEOUT_MS): Promise<WorkerHelloMessage> {
    if (this.hello) return this.hello;
    validateHandshakeTimeout(timeoutMs);
    this.helloWaiter ??= new Promise<WorkerHelloMessage>((resolve, reject) => {
      this.resolveHello = resolve;
      this.rejectHello = reject;
    });
    await withTimeout(this.connect(), timeoutMs, 'Worker hello connection timed out.');
    return withTimeout(this.helloWaiter, timeoutMs, 'Worker hello timed out.');
  }

  async waitForReady(timeoutMs = DEFAULT_HANDSHAKE_TIMEOUT_MS): Promise<void> {
    if (this.ready) return;
    validateHandshakeTimeout(timeoutMs);
    this.readyWaiter ??= new Promise<void>((resolve, reject) => {
      this.resolveReady = resolve;
      this.rejectReady = reject;
    });
    await withTimeout(this.connect(), timeoutMs, 'Worker ready connection timed out.');
    return withTimeout(this.readyWaiter, timeoutMs, 'Worker ready timed out.');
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
    this.buffer = Buffer.concat([this.buffer, chunk]);
    if (this.buffer.byteLength > this.maxBytes + 1) {
      this.close();
      return;
    }
    let newline = this.buffer.indexOf(0x0a);
    while (newline >= 0) {
      const raw = this.buffer.subarray(0, newline).toString('utf8');
      this.buffer = this.buffer.subarray(newline + 1);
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
      newline = this.buffer.indexOf(0x0a);
    }
  }

  private rejectAll(error: Error): void {
    for (const pending of this.pending.values()) pending.reject(error);
    this.pending.clear();
  }

  private rejectWaiters(error: Error): void {
    this.rejectHello?.(error);
    this.rejectReady?.(error);
    this.rejectHello = undefined;
    this.rejectReady = undefined;
    this.resolveHello = undefined;
    this.resolveReady = undefined;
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
