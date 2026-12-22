import { existsSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { Worker } from 'node:worker_threads';
import { pathToFileURL } from 'node:url';
import { hashParserInput, validateParserRequest, validateParserSnapshot } from './protocol';
import type {
  ParserJobProgress,
  ParserJobRequest,
  ParserJobResult,
  ParserOptions,
  ParserProgress,
} from './protocol';
import type { MibTextFile } from '../types';
import type { NodeParserWorkerRequest, NodeParserWorkerResponse } from './node-worker';

export type ParserWorkerFailureCode =
  | 'PARSER_PROTOCOL'
  | 'PARSER_WORKER_MESSAGE'
  | 'PARSER_WORKER_BUSY'
  | 'PARSER_WORKER_CRASHED'
  | 'PARSER_WORKER_TIMEOUT'
  | 'PARSER_WORKER_UNAVAILABLE'
  | 'PARSER_SHUTDOWN';

export class ParserWorkerError extends Error {
  readonly code: ParserWorkerFailureCode | string;
  readonly jobId?: string;

  constructor(code: ParserWorkerFailureCode | string, message: string, jobId?: string) {
    super(message);
    this.name = 'ParserWorkerError';
    this.code = code;
    this.jobId = jobId;
  }
}

export interface NodeParserWorkerLike {
  postMessage(message: NodeParserWorkerRequest): void;
  on(event: 'message', listener: (message: unknown) => void): this;
  on(event: 'error', listener: (error: unknown) => void): this;
  on(event: 'exit', listener: (code: number) => void): this;
  off?(event: 'message', listener: (message: unknown) => void): this;
  off?(event: 'error', listener: (error: unknown) => void): this;
  off?(event: 'exit', listener: (code: number) => void): this;
  removeListener?(event: 'message', listener: (message: unknown) => void): this;
  removeListener?(event: 'error', listener: (error: unknown) => void): this;
  removeListener?(event: 'exit', listener: (code: number) => void): this;
  terminate(): Promise<number> | number;
}

export interface NodeParserClientOptions {
  /** Override the host-derived pool size; useful for deterministic tests. */
  poolSize?: number;
  /** Default per-job timeout. Individual jobs may override it. */
  timeoutMs?: number;
  workerFactory?: () => NodeParserWorkerLike;
}

export interface ParserClientJobOptions extends ParserOptions {
  timeoutMs?: number;
  onProgress?: (progress: ParserProgress) => void;
}

export interface ParserClientJob {
  readonly id: string;
  readonly promise: Promise<ParserJobResult>;
  cancel(reason?: string): void;
}

export interface NodeParserClient {
  submit(request: ParserJobRequest, options?: ParserClientJobOptions): ParserClientJob;
  parse(request: ParserJobRequest, options?: ParserClientJobOptions): Promise<ParserJobResult>;
  parseFiles(files: readonly MibTextFile[], options?: ParserClientJobOptions): ParserClientJob;
  shutdown(): Promise<void>;
  close(): Promise<void>;
}

function createDefaultWorker(): NodeParserWorkerLike {
  // The server bundle is CommonJS and places a standalone worker next to the
  // entrypoint.  Prefer that artifact when __dirname is available; source
  // development remains ESM/tsx and uses the TypeScript worker URL below.
  // Some source runners (Vitest) define __dirname too, next to the .ts worker.
  const fromSource =
    typeof __dirname !== 'string' ||
    (!existsSync(join(__dirname, 'node-worker.cjs')) && existsSync(join(__dirname, 'node-worker.ts')));
  const workerUrl = fromSource
    ? new URL('./node-worker.ts', import.meta.url)
    : pathToFileURL(join(__dirname, 'node-worker.cjs'));
  // Vitest/Node source runs type-stripped .ts workers without the bundler
  // resolver, so extensionless internal imports need the workspace TS loader.
  // Built desktop/server artifacts use .js worker URLs and must not inherit a
  // development-only loader.
  const needsTypeScriptLoader = workerUrl.pathname.endsWith('.ts') &&
    !process.execArgv.some((argument) => /(?:tsx|ts-node|typescript)/i.test(argument));
  return new Worker(workerUrl, needsTypeScriptLoader
    ? { execArgv: [...process.execArgv, '--import', 'tsx'] }
    : undefined);
}

export function nodeParserPoolSize(cores = availableParallelism()): number {
  return Math.max(1, Math.min(2, Math.trunc(cores) - 1));
}

export function createParserJobRequest(
  files: readonly MibTextFile[],
  options: ParserOptions = {},
): ParserJobRequest {
  const copy = files.map((file) => ({ ...file }));
  return {
    protocolVersion: 1,
    files: copy,
    options: { ...options },
    inputHash: hashParserInput(copy),
  };
}

interface Job {
  id: string;
  request: ParserJobRequest;
  options: ParserClientJobOptions;
  resolve: (result: ParserJobResult) => void;
  reject: (error: unknown) => void;
  promise: Promise<ParserJobResult>;
  state: 'queued' | 'running';
  slot?: Slot;
  timer?: ReturnType<typeof setTimeout>;
  cancelled: boolean;
  lastProgress?: ParserProgress;
}

interface Slot {
  worker: NodeParserWorkerLike;
  job?: Job;
  retiring: boolean;
  handlingFailure: boolean;
  /** Set once the worker answered; until then a failure means it never loaded. */
  responded?: boolean;
  handlers: {
    message: (message: unknown) => void;
    error: (error: unknown) => void;
    exit: (code: number) => void;
  };
}

const DEFAULT_TIMEOUT_MS = 30_000;
const MAX_CONSECUTIVE_RESTARTS = 3;

function boundedMessage(value: unknown): string {
  const message = value instanceof Error ? value.message : String(value);
  return message.slice(0, 1_000);
}

function stageRank(stage: ParserProgress['stage']): number {
  switch (stage) {
    case 'queued': return 0;
    case 'parsing': return 1;
    case 'completed':
    case 'cancelled':
    case 'failed': return 2;
  }
}

function cancelledResult(request: ParserJobRequest, reason?: string): ParserJobResult {
  const progress: ParserProgress = { stage: 'cancelled', completed: 0, total: request.files.length };
  return {
    protocolVersion: request.protocolVersion,
    snapshot: {
      protocolVersion: request.protocolVersion,
      hashAlgorithm: 'fnv1a-64',
      inputHash: request.inputHash,
      files: request.files.map((file) => ({ ...file })),
      normalizedFiles: request.files.map((file) => ({ ...file })),
      loaded: [],
      parsedFiles: [],
      diagnostics: [],
      symbols: [],
      tables: [],
      imports: [],
      progress,
      errors: [{ code: 'PARSER_CANCELLED', message: reason ?? 'Parser job cancelled before dispatch' }],
    },
  };
}

function removeListener(
  worker: NodeParserWorkerLike,
  event: 'message' | 'error' | 'exit',
  listener: ((message: unknown) => void) | ((code: number) => void),
): void {
  const emitter = worker as unknown as {
    off?: (event: 'message' | 'error' | 'exit', listener: (...args: never[]) => void) => void;
    removeListener?: (event: 'message' | 'error' | 'exit', listener: (...args: never[]) => void) => void;
  };
  if (emitter.off) emitter.off(event, listener as (...args: never[]) => void);
  else emitter.removeListener?.(event, listener as (...args: never[]) => void);
}

class NodeParserClientImpl implements NodeParserClient {
  private readonly slots: Slot[] = [];
  private readonly queue: Job[] = [];
  private readonly jobs = new Map<string, Job>();
  private readonly workerFactory: () => NodeParserWorkerLike;
  private readonly timeoutMs: number;
  private sequence = 0;
  private closed = false;
  private unavailable = false;
  private failures = 0;

  constructor(options: NodeParserClientOptions = {}) {
    const poolSize = Math.max(1, Math.min(2, Math.trunc(options.poolSize ?? nodeParserPoolSize())));
    this.timeoutMs = Math.max(1, Math.trunc(options.timeoutMs ?? DEFAULT_TIMEOUT_MS));
    this.workerFactory = options.workerFactory ?? createDefaultWorker;
    for (let index = 0; index < poolSize; index += 1) this.addSlot();
  }

  submit(request: ParserJobRequest, options: ParserClientJobOptions = {}): ParserClientJob {
    validateParserRequest(request);
    const id = `parser-job-${++this.sequence}`;
    let resolve!: (result: ParserJobResult) => void;
    let reject!: (error: unknown) => void;
    const promise = new Promise<ParserJobResult>((resolvePromise, rejectPromise) => {
      resolve = resolvePromise;
      reject = rejectPromise;
    });
    const job: Job = {
      id,
      request: { ...request, files: request.files.map((file) => ({ ...file })), options: { ...request.options } },
      options: { ...options },
      resolve,
      reject,
      promise,
      state: 'queued',
      cancelled: false,
    };
    this.jobs.set(id, job);
    if (this.closed) {
      this.failJob(job, new ParserWorkerError('PARSER_SHUTDOWN', 'Parser client is shut down', id));
    } else if (this.unavailable) {
      this.failJob(job, new ParserWorkerError('PARSER_WORKER_UNAVAILABLE', 'Parser worker is unavailable', id));
    } else {
      this.queue.push(job);
      this.drain();
    }
    return {
      id,
      promise,
      cancel: (reason?: string) => this.cancel(job, reason),
    };
  }

  parse(request: ParserJobRequest, options?: ParserClientJobOptions): Promise<ParserJobResult> {
    return this.submit(request, options).promise;
  }

  parseFiles(files: readonly MibTextFile[], options: ParserClientJobOptions = {}): ParserClientJob {
    const { timeoutMs, onProgress, yieldEvery, ...parserOptions } = options;
    return this.submit(createParserJobRequest(files, { ...parserOptions, ...(yieldEvery === undefined ? {} : { yieldEvery }) }), {
      timeoutMs,
      onProgress,
    });
  }

  async shutdown(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    const shutdownError = new ParserWorkerError('PARSER_SHUTDOWN', 'Parser client shut down');
    for (const job of [...this.jobs.values()]) this.failJob(job, new ParserWorkerError(shutdownError.code, shutdownError.message, job.id));
    this.queue.length = 0;
    const terminations = this.slots.map((slot) => {
      slot.retiring = true;
      this.detach(slot);
      return Promise.resolve(slot.worker.terminate()).catch(() => undefined);
    });
    await Promise.all(terminations);
    this.slots.length = 0;
  }

  close(): Promise<void> {
    return this.shutdown();
  }

  private addSlot(): void {
    let worker: NodeParserWorkerLike;
    try {
      worker = this.workerFactory();
    } catch (error) {
      throw new ParserWorkerError('PARSER_WORKER_UNAVAILABLE', `Could not create parser worker: ${boundedMessage(error)}`);
    }
    const slot = {} as Slot;
    slot.worker = worker;
    slot.retiring = false;
    slot.handlingFailure = false;
    slot.handlers = {
      message: (message) => this.onMessage(slot, message),
      error: (error) => this.onFailure(slot, 'PARSER_WORKER_CRASHED', `Parser worker crashed: ${boundedMessage(error)}`),
      exit: (code) => {
        if (!slot.retiring && code !== 0) this.onFailure(slot, 'PARSER_WORKER_CRASHED', `Parser worker exited with code ${code}`);
        else if (!slot.retiring && code === 0) this.onFailure(slot, 'PARSER_WORKER_CRASHED', 'Parser worker exited unexpectedly');
      },
    };
    worker.on('message', slot.handlers.message);
    worker.on('error', slot.handlers.error);
    worker.on('exit', slot.handlers.exit);
    this.slots.push(slot);
  }

  private detach(slot: Slot): void {
    removeListener(slot.worker, 'message', slot.handlers.message);
    removeListener(slot.worker, 'error', slot.handlers.error);
    removeListener(slot.worker, 'exit', slot.handlers.exit);
  }

  private drain(): void {
    if (this.closed) return;
    for (const slot of this.slots) {
      if (slot.retiring || slot.job) continue;
      const job = this.queue.shift();
      if (!job) return;
      if (job.cancelled) {
        this.resolveJob(job, cancelledResult(job.request, 'Parser job cancelled before dispatch'));
        continue;
      }
      slot.job = job;
      job.slot = slot;
      job.state = 'running';
      const timeoutMs = Math.max(1, Math.trunc(job.options.timeoutMs ?? this.timeoutMs));
      job.timer = setTimeout(() => this.onTimeout(job), timeoutMs);
      try {
        const message: NodeParserWorkerRequest = { type: 'parse', jobId: job.id, request: job.request };
        slot.worker.postMessage(message);
      } catch (error) {
        this.onFailure(slot, 'PARSER_WORKER_CRASHED', `Could not send parser job: ${boundedMessage(error)}`);
      }
    }
  }

  private cancel(job: Job, reason?: string): void {
    if (!this.jobs.has(job.id) || job.cancelled) return;
    job.cancelled = true;
    if (job.state === 'queued') {
      const index = this.queue.indexOf(job);
      if (index >= 0) this.queue.splice(index, 1);
      this.resolveJob(job, cancelledResult(job.request, reason));
      return;
    }
    try {
      job.slot?.worker.postMessage({ type: 'cancel', jobId: job.id, ...(reason ? { reason } : {}) });
    } catch (error) {
      this.onFailure(job.slot!, 'PARSER_WORKER_CRASHED', `Could not cancel parser job: ${boundedMessage(error)}`);
    }
  }

  private onTimeout(job: Job): void {
    if (!this.jobs.has(job.id)) return;
    const slot = job.slot;
    this.failJob(job, new ParserWorkerError('PARSER_WORKER_TIMEOUT', 'Parser worker timed out', job.id));
    if (slot) void this.retireAndReplace(slot);
  }

  private onMessage(slot: Slot, message: unknown): void {
    slot.responded = true;
    if (!slot.job || !message || typeof message !== 'object') return;
    const job = slot.job;
    const response = message as Partial<NodeParserWorkerResponse>;
    if (response.jobId !== job.id) return;
    if (response.type === 'progress') {
      const progress = response.progress as ParserJobProgress | undefined;
      if (!progress || progress.protocolVersion !== job.request.protocolVersion || progress.inputHash !== job.request.inputHash) {
        this.onFailure(slot, 'PARSER_PROTOCOL', 'Parser worker returned invalid progress metadata');
        return;
      }
      if (!this.acceptProgress(job, progress.progress)) return;
      job.options.onProgress?.({ ...progress.progress });
      return;
    }
    if (response.type === 'result') {
      const result = response.result as ParserJobResult | undefined;
      try {
        if (!result) throw new Error('Parser worker returned no result');
        validateParserSnapshot(result.snapshot);
        if (result.protocolVersion !== job.request.protocolVersion || result.snapshot.inputHash !== job.request.inputHash) {
          throw new Error('Parser worker returned a result for a different request');
        }
        this.failures = 0;
        this.resolveJob(job, result);
      } catch (error) {
        this.failJob(job, new ParserWorkerError('PARSER_PROTOCOL', boundedMessage(error), job.id));
        void this.retireAndReplace(slot);
      }
      return;
    }
    if (response.type === 'error') {
      const error = response.error as { code?: unknown; message?: unknown } | undefined;
      this.failJob(job, new ParserWorkerError(
        typeof error?.code === 'string' ? error.code : 'PARSER_WORKER_MESSAGE',
        typeof error?.message === 'string' ? error.message.slice(0, 1_000) : 'Parser worker reported an error',
        job.id,
      ));
    }
  }

  private acceptProgress(job: Job, progress: ParserProgress): boolean {
    if (!Number.isInteger(progress.completed) || !Number.isInteger(progress.total) || progress.total !== job.request.files.length) return false;
    if (progress.completed < 0 || progress.completed > progress.total) return false;
    const previous = job.lastProgress;
    if (previous && (stageRank(progress.stage) < stageRank(previous.stage) || progress.completed < previous.completed)) return false;
    job.lastProgress = { ...progress };
    return true;
  }

  private resolveJob(job: Job, result: ParserJobResult): void {
    if (!this.jobs.has(job.id)) return;
    this.finishJob(job);
    job.resolve(result);
    this.drain();
  }

  private failJob(job: Job, error: unknown): void {
    if (!this.jobs.has(job.id)) return;
    this.finishJob(job);
    job.reject(error);
    this.drain();
  }

  private finishJob(job: Job): void {
    this.jobs.delete(job.id);
    if (job.timer) clearTimeout(job.timer);
    job.timer = undefined;
    if (job.slot?.job === job) job.slot.job = undefined;
    job.slot = undefined;
  }

  private disable(message: string): void {
    this.unavailable = true;
    for (const slot of this.slots.splice(0)) {
      slot.retiring = true;
      this.detach(slot);
      // A worker that failed to load may still emit a late error.
      slot.worker.on('error', () => undefined);
      void Promise.resolve(slot.worker.terminate()).catch(() => undefined);
    }
    this.queue.length = 0;
    for (const job of [...this.jobs.values()]) {
      this.finishJob(job);
      job.reject(new ParserWorkerError('PARSER_WORKER_UNAVAILABLE', message, job.id));
    }
  }

  private onFailure(slot: Slot, code: ParserWorkerFailureCode, message: string): void {
    if (slot.retiring || slot.handlingFailure) return;
    if (!slot.responded && slot.job === undefined) {
      this.disable(`Parser worker is unavailable: ${message}`);
      return;
    }
    if (!slot.responded && /cannot find module|module_not_found/i.test(message)) {
      this.disable(`Parser worker is unavailable: ${message}`);
      return;
    }
    if (++this.failures > MAX_CONSECUTIVE_RESTARTS) {
      this.disable(`Parser worker is unavailable after repeated failures: ${message}`);
      return;
    }
    slot.handlingFailure = true;
    const job = slot.job;
    if (job) this.failJob(job, new ParserWorkerError(code, message, job.id));
    void this.retireAndReplace(slot);
  }

  private async retireAndReplace(slot: Slot): Promise<void> {
    if (slot.retiring) return;
    slot.retiring = true;
    this.detach(slot);
    const index = this.slots.indexOf(slot);
    if (index >= 0) this.slots.splice(index, 1);
    await Promise.resolve(slot.worker.terminate()).catch(() => undefined);
    if (this.closed) return;
    try {
      const before = this.slots.length;
      this.addSlot();
      if (this.slots.length > before) this.drain();
    } catch {
      const error = new ParserWorkerError('PARSER_WORKER_UNAVAILABLE', 'Parser worker is unavailable');
      for (const job of [...this.queue]) {
        const index = this.queue.indexOf(job);
        if (index >= 0) this.queue.splice(index, 1);
        this.failJob(job, new ParserWorkerError(error.code, error.message, job.id));
      }
    }
  }
}

export function createNodeParserClient(options?: NodeParserClientOptions): NodeParserClient {
  return new NodeParserClientImpl(options);
}
