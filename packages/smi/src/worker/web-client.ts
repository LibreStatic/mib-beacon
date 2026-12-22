import { hashParserInput, validateParserRequest, validateParserSnapshot } from './protocol';
import type {
  ParserJobProgress,
  ParserJobRequest,
  ParserJobResult,
  ParserOptions,
  ParserProgress,
} from './protocol';
import type { MibTextFile } from '../types';
import type { WebParserWorkerRequest, WebParserWorkerResponse } from './web-worker';

export type WebParserWorkerFailureCode =
  | 'PARSER_PROTOCOL'
  | 'PARSER_WORKER_MESSAGE'
  | 'PARSER_WORKER_BUSY'
  | 'PARSER_WORKER_CRASHED'
  | 'PARSER_WORKER_TIMEOUT'
  | 'PARSER_WORKER_UNAVAILABLE'
  | 'PARSER_SHUTDOWN';

export class WebParserWorkerError extends Error {
  readonly code: WebParserWorkerFailureCode | string;
  readonly jobId?: string;

  constructor(code: WebParserWorkerFailureCode | string, message: string, jobId?: string) {
    super(message);
    this.name = 'WebParserWorkerError';
    this.code = code;
    this.jobId = jobId;
  }
}

export interface WebParserWorkerLike {
  postMessage(message: WebParserWorkerRequest): void;
  terminate(): void;
  addEventListener?(type: 'message', listener: (event: { data: unknown }) => void): void;
  addEventListener?(type: 'error' | 'messageerror', listener: (event: unknown) => void): void;
  removeEventListener?(type: 'message', listener: (event: { data: unknown }) => void): void;
  removeEventListener?(type: 'error' | 'messageerror', listener: (event: unknown) => void): void;
  onmessage?: ((event: { data: unknown }) => void) | null;
  onerror?: ((event: unknown) => void) | null;
  onmessageerror?: ((event: unknown) => void) | null;
}

export interface WebParserClientOptions {
  timeoutMs?: number;
  workerFactory?: () => WebParserWorkerLike;
}

export interface WebParserClientJobOptions extends ParserOptions {
  timeoutMs?: number;
  onProgress?: (progress: ParserProgress) => void;
}

export interface WebParserClientJob {
  readonly id: string;
  readonly promise: Promise<ParserJobResult>;
  cancel(reason?: string): void;
}

export interface WebParserClient {
  submit(request: ParserJobRequest, options?: WebParserClientJobOptions): WebParserClientJob;
  parse(request: ParserJobRequest, options?: WebParserClientJobOptions): Promise<ParserJobResult>;
  parseFiles(files: readonly MibTextFile[], options?: WebParserClientJobOptions): WebParserClientJob;
  shutdown(): Promise<void>;
  close(): Promise<void>;
}

export function createParserJobRequest(
  files: readonly MibTextFile[],
  options: ParserOptions = {},
): ParserJobRequest {
  const copy = files.map((file) => ({ ...file }));
  return { protocolVersion: 1, files: copy, options: { ...options }, inputHash: hashParserInput(copy) };
}

interface Job {
  id: string;
  request: ParserJobRequest;
  options: WebParserClientJobOptions;
  resolve: (result: ParserJobResult) => void;
  reject: (error: unknown) => void;
  promise: Promise<ParserJobResult>;
  state: 'queued' | 'running';
  timer?: ReturnType<typeof setTimeout>;
  cancelled: boolean;
  lastProgress?: ParserProgress;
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
      loaded: [], parsedFiles: [], diagnostics: [], symbols: [], tables: [], imports: [], progress,
      errors: [{ code: 'PARSER_CANCELLED', message: reason ?? 'Parser job cancelled before dispatch' }],
    },
  };
}

class WebParserClientImpl implements WebParserClient {
  private worker: WebParserWorkerLike;
  private readonly workerFactory: () => WebParserWorkerLike;
  private readonly queue: Job[] = [];
  private readonly jobs = new Map<string, Job>();
  private readonly timeoutMs: number;
  private sequence = 0;
  private active: Job | undefined;
  private closed = false;
  /** A worker that never answered could not be loaded; recreating it would loop. */
  private responded = false;
  private unavailable = false;
  private failures = 0;
  private usingEventListeners = false;
  private readonly onMessage = (event: { data: unknown }) => this.handleMessage(event.data);
  private readonly onError = (event: unknown) => {
    // A script that cannot be fetched or evaluated reports an Event before any
    // message; a running worker always answers a job before it can fail.
    if (this.responded || event instanceof Error)
      this.failActive('PARSER_WORKER_CRASHED', `Parser worker crashed: ${boundedMessage(event)}`);
    else this.disable(`Parser worker is unavailable: it failed to load (${boundedMessage(event)})`);
  };
  private readonly onMessageError = (event: unknown) => this.failActive('PARSER_WORKER_MESSAGE', `Parser worker message failed: ${boundedMessage(event)}`);

  constructor(options: WebParserClientOptions = {}) {
    this.timeoutMs = Math.max(1, Math.trunc(options.timeoutMs ?? DEFAULT_TIMEOUT_MS));
    try {
      this.workerFactory = options.workerFactory ?? defaultWorker;
      this.worker = this.workerFactory();
    } catch (error) {
      throw new WebParserWorkerError('PARSER_WORKER_UNAVAILABLE', `Could not create parser worker: ${boundedMessage(error)}`);
    }
    this.attach();
  }

  submit(request: ParserJobRequest, options: WebParserClientJobOptions = {}): WebParserClientJob {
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
      options: { ...options }, resolve, reject, promise, state: 'queued', cancelled: false,
    };
    this.jobs.set(id, job);
    if (this.closed) this.failJob(job, new WebParserWorkerError('PARSER_SHUTDOWN', 'Parser client is shut down', id));
    else if (this.unavailable) this.failJob(job, new WebParserWorkerError('PARSER_WORKER_UNAVAILABLE', 'Parser worker is unavailable', id));
    else { this.queue.push(job); this.drain(); }
    return { id, promise, cancel: (reason?: string) => this.cancel(job, reason) };
  }

  parse(request: ParserJobRequest, options?: WebParserClientJobOptions): Promise<ParserJobResult> {
    return this.submit(request, options).promise;
  }

  parseFiles(files: readonly MibTextFile[], options: WebParserClientJobOptions = {}): WebParserClientJob {
    const { timeoutMs, onProgress, yieldEvery, ...parserOptions } = options;
    return this.submit(createParserJobRequest(files, { ...parserOptions, ...(yieldEvery === undefined ? {} : { yieldEvery }) }), { timeoutMs, onProgress });
  }

  async shutdown(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    for (const job of [...this.jobs.values()]) this.failJob(job, new WebParserWorkerError('PARSER_SHUTDOWN', 'Parser client shut down', job.id));
    this.queue.length = 0;
    this.detach();
    this.worker.terminate();
  }

  close(): Promise<void> { return this.shutdown(); }

  private attach(): void {
    if (this.worker.addEventListener) {
      this.usingEventListeners = true;
      this.worker.addEventListener('message', this.onMessage);
      this.worker.addEventListener('error', this.onError);
      this.worker.addEventListener('messageerror', this.onMessageError);
      return;
    }
    this.worker.onmessage = this.onMessage;
    this.worker.onerror = this.onError;
    this.worker.onmessageerror = this.onMessageError;
  }

  private detach(): void {
    if (this.usingEventListeners) {
      this.worker.removeEventListener?.('message', this.onMessage);
      this.worker.removeEventListener?.('error', this.onError);
      this.worker.removeEventListener?.('messageerror', this.onMessageError);
      return;
    }
    this.worker.onmessage = null;
    this.worker.onerror = null;
    this.worker.onmessageerror = null;
  }

  private drain(): void {
    if (this.closed || this.active) return;
    const job = this.queue.shift();
    if (!job) return;
    if (job.cancelled) { this.resolveJob(job, cancelledResult(job.request)); this.drain(); return; }
    this.active = job;
    job.state = 'running';
    const timeoutMs = Math.max(1, Math.trunc(job.options.timeoutMs ?? this.timeoutMs));
    job.timer = setTimeout(() => this.onTimeout(job), timeoutMs);
    try { this.worker.postMessage({ type: 'parse', jobId: job.id, request: job.request }); }
    catch (error) { this.failActive('PARSER_WORKER_CRASHED', `Could not send parser job: ${boundedMessage(error)}`); }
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
    try { this.worker.postMessage({ type: 'cancel', jobId: job.id, ...(reason ? { reason } : {}) }); }
    catch (error) { this.failActive('PARSER_WORKER_CRASHED', `Could not cancel parser job: ${boundedMessage(error)}`); }
  }

  private onTimeout(job: Job): void {
    if (!this.jobs.has(job.id)) return;
    this.failJob(job, new WebParserWorkerError('PARSER_WORKER_TIMEOUT', 'Parser worker timed out', job.id));
    this.replaceWorker();
  }

  private handleMessage(message: unknown): void {
    const job = this.active;
    if (!job || !message || typeof message !== 'object') return;
    const response = message as Partial<WebParserWorkerResponse>;
    if (response.jobId !== job.id) return;
    this.responded = true;
    if (response.type === 'progress') {
      const progress = response.progress as ParserJobProgress | undefined;
      if (!progress || progress.protocolVersion !== job.request.protocolVersion || progress.inputHash !== job.request.inputHash) {
        this.failActive('PARSER_PROTOCOL', 'Parser worker returned invalid progress metadata'); return;
      }
      if (!this.acceptProgress(job, progress.progress)) return;
      job.options.onProgress?.({ ...progress.progress });
      return;
    }
    if (response.type === 'result') {
      try {
        const result = response.result as ParserJobResult | undefined;
        if (!result) throw new Error('Parser worker returned no result');
        validateParserSnapshot(result.snapshot);
        if (result.protocolVersion !== job.request.protocolVersion || result.snapshot.inputHash !== job.request.inputHash) throw new Error('Parser worker returned a result for a different request');
        this.failures = 0;
        this.resolveJob(job, result);
      } catch (error) {
        this.failJob(job, new WebParserWorkerError('PARSER_PROTOCOL', boundedMessage(error), job.id));
        this.replaceWorker();
      }
      return;
    }
    if (response.type === 'error') {
      const error = response.error as { code?: unknown; message?: unknown } | undefined;
      this.failActive(typeof error?.code === 'string' ? error.code : 'PARSER_WORKER_MESSAGE', typeof error?.message === 'string' ? error.message.slice(0, 1_000) : 'Parser worker reported an error');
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
    this.finishJob(job); job.resolve(result); this.drain();
  }

  private failJob(job: Job, error: unknown): void {
    if (!this.jobs.has(job.id)) return;
    this.finishJob(job); job.reject(error); if (this.active === job) this.active = undefined; this.drain();
  }

  private finishJob(job: Job): void {
    this.jobs.delete(job.id);
    if (job.timer) clearTimeout(job.timer);
    job.timer = undefined;
    if (this.active === job) this.active = undefined;
  }

  private failActive(code: WebParserWorkerFailureCode | string, message: string): void {
    const job = this.active;
    if (job) this.failJob(job, new WebParserWorkerError(code, message, job.id));
    this.replaceWorker();
  }

  private disable(message: string): void {
    this.unavailable = true;
    this.detach();
    this.worker.terminate();
    this.active = undefined;
    this.queue.length = 0;
    for (const job of [...this.jobs.values()]) {
      this.finishJob(job);
      job.reject(new WebParserWorkerError('PARSER_WORKER_UNAVAILABLE', message, job.id));
    }
  }

  private replaceWorker(): void {
    if (this.closed || this.unavailable) return;
    if (++this.failures > MAX_CONSECUTIVE_RESTARTS) {
      this.disable('Parser worker is unavailable after repeated failures');
      return;
    }
    this.detach();
    this.worker.terminate();
    this.active = undefined;
    let next: WebParserWorkerLike;
    try { next = this.workerFactory(); }
    catch {
      for (const job of [...this.queue]) { const index = this.queue.indexOf(job); if (index >= 0) this.queue.splice(index, 1); this.failJob(job, new WebParserWorkerError('PARSER_WORKER_UNAVAILABLE', 'Parser worker is unavailable', job.id)); }
      return;
    }
    this.worker = next;
    this.responded = false;
    this.usingEventListeners = false;
    this.attach();
    this.drain();
  }
}

// The renderer-safe typecheck has no DOM lib; hosts without Worker fail the guard.
declare const Worker: new (url: URL, options: { type: 'module' }) => unknown;

function defaultWorker(): WebParserWorkerLike {
  if (typeof Worker !== 'function') throw new Error('Web Worker is unavailable');
  // Bundlers only compile a worker when they see this literal expression.
  return new Worker(new URL('./web-worker.ts', import.meta.url), {
    type: 'module',
  }) as unknown as WebParserWorkerLike;
}

export function createWebParserClient(options?: WebParserClientOptions): WebParserClient {
  return new WebParserClientImpl(options);
}
