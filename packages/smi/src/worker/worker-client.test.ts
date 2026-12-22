import { describe, expect, it } from 'vitest';
import { parseToSnapshot } from '../parser';
import type { MibTextFile } from '../types';
import type { ParserJobRequest, ParserJobResult } from './protocol';
import {
  createNodeParserClient,
  createParserJobRequest as createNodeRequest,
  nodeParserPoolSize,
  type NodeParserWorkerLike,
} from './node-client';
import type { NodeParserWorkerRequest, NodeParserWorkerResponse } from './node-worker';
import {
  createParserJobRequest as createWebRequest,
  createWebParserClient,
  type WebParserWorkerLike,
} from './web-client';
import type { WebParserWorkerRequest, WebParserWorkerResponse } from './web-worker';

const files: MibTextFile[] = [
  { name: 'one.mib', content: 'ONE-MIB DEFINITIONS ::= BEGIN\noneRoot OBJECT IDENTIFIER ::= { iso 424242 }\nEND' },
  { name: 'two.mib', content: 'TWO-MIB DEFINITIONS ::= BEGIN\ntwoRoot OBJECT IDENTIFIER ::= { iso 424243 }\nEND' },
];

class FakeNodeWorker implements NodeParserWorkerLike {
  readonly posted: NodeParserWorkerRequest[] = [];
  terminated = false;
  onPost?: (message: NodeParserWorkerRequest, worker: FakeNodeWorker) => void;
  private messageListener?: (message: unknown) => void;
  private errorListener?: (error: unknown) => void;
  private exitListener?: (code: number) => void;

  on(event: 'message', listener: (message: unknown) => void): this;
  on(event: 'error', listener: (error: unknown) => void): this;
  on(event: 'exit', listener: (code: number) => void): this;
  on(event: 'message' | 'error' | 'exit', listener: ((message: unknown) => void) | ((code: number) => void)): this {
    if (event === 'message') this.messageListener = listener as (message: unknown) => void;
    else if (event === 'error') this.errorListener = listener as (error: unknown) => void;
    else this.exitListener = listener as (code: number) => void;
    return this;
  }

  off(event: 'message', listener: (message: unknown) => void): this;
  off(event: 'error', listener: (error: unknown) => void): this;
  off(event: 'exit', listener: (code: number) => void): this;
  off(event: 'message' | 'error' | 'exit', listener: ((message: unknown) => void) | ((code: number) => void)): this {
    if (event === 'message' && this.messageListener === listener) this.messageListener = undefined;
    if (event === 'error' && this.errorListener === listener) this.errorListener = undefined;
    if (event === 'exit' && this.exitListener === listener) this.exitListener = undefined;
    return this;
  }

  postMessage(message: NodeParserWorkerRequest): void {
    this.posted.push(message);
    this.onPost?.(message, this);
  }

  terminate(): Promise<number> {
    this.terminated = true;
    this.exitListener?.(1);
    return Promise.resolve(1);
  }

  emitMessage(message: NodeParserWorkerResponse): void { this.messageListener?.(message); }
  emitError(error: unknown): void { this.errorListener?.(error); }
}

class FakeWebWorker implements WebParserWorkerLike {
  readonly posted: WebParserWorkerRequest[] = [];
  terminated = false;
  onPost?: (message: WebParserWorkerRequest, worker: FakeWebWorker) => void;
  private messageListener?: (event: { data: unknown }) => void;
  private errorListener?: (event: unknown) => void;
  private messageErrorListener?: (event: unknown) => void;

  addEventListener(type: 'message', listener: (event: { data: unknown }) => void): void;
  addEventListener(type: 'error' | 'messageerror', listener: (event: unknown) => void): void;
  addEventListener(type: 'message' | 'error' | 'messageerror', listener: ((event: { data: unknown }) => void) | ((event: unknown) => void)): void {
    if (type === 'message') this.messageListener = listener as (event: { data: unknown }) => void;
    else if (type === 'error') this.errorListener = listener as (event: unknown) => void;
    else this.messageErrorListener = listener as (event: unknown) => void;
  }

  removeEventListener(type: 'message', listener: (event: { data: unknown }) => void): void;
  removeEventListener(type: 'error' | 'messageerror', listener: (event: unknown) => void): void;
  removeEventListener(type: 'message' | 'error' | 'messageerror', listener: ((event: { data: unknown }) => void) | ((event: unknown) => void)): void {
    if (type === 'message' && this.messageListener === listener) this.messageListener = undefined;
    if (type === 'error' && this.errorListener === listener) this.errorListener = undefined;
    if (type === 'messageerror' && this.messageErrorListener === listener) this.messageErrorListener = undefined;
  }

  postMessage(message: WebParserWorkerRequest): void {
    this.posted.push(message);
    this.onPost?.(message, this);
  }

  terminate(): void { this.terminated = true; }
  emitMessage(message: WebParserWorkerResponse): void { this.messageListener?.({ data: message }); }
  emitError(error: unknown): void { this.errorListener?.(error); }
}

async function successfulResult(request: ParserJobRequest): Promise<ParserJobResult> {
  const snapshot = await parseToSnapshot(request.files, request.options);
  return { protocolVersion: request.protocolVersion, snapshot };
}

describe('parser worker pool sizing', () => {
  it.each([
    [1, 1],
    [2, 1],
    [3, 2],
    [8, 2],
  ])('selects %i cores -> %i workers', (cores, expected) => {
    expect(nodeParserPoolSize(cores)).toBe(expected);
  });
});

describe('Node parser worker client', () => {
  it('reports ordered progress, resolves success, and reuses a worker', async () => {
    const workers: FakeNodeWorker[] = [];
    const client = createNodeParserClient({
      poolSize: 1,
      workerFactory: () => {
        const worker = new FakeNodeWorker();
        workers.push(worker);
        worker.onPost = (message, current) => {
          if (message.type !== 'parse') return;
          void successfulResult(message.request).then((result) => {
            current.emitMessage({ type: 'progress', jobId: message.jobId, progress: { protocolVersion: 1, inputHash: message.request.inputHash, progress: { stage: 'queued', completed: 0, total: files.length } } });
            current.emitMessage({ type: 'progress', jobId: message.jobId, progress: { protocolVersion: 1, inputHash: message.request.inputHash, progress: { stage: 'parsing', completed: files.length, total: files.length, file: files.at(-1)?.name } } });
            current.emitMessage({ type: 'progress', jobId: message.jobId, progress: { protocolVersion: 1, inputHash: message.request.inputHash, progress: result.snapshot.progress } });
            current.emitMessage({ type: 'result', jobId: message.jobId, result });
          });
        };
        return worker;
      },
    });
    const progress: string[] = [];
    const first = client.parse(createNodeRequest(files), { onProgress: (value) => progress.push(value.stage) });
    expect((await first).snapshot.progress.stage).toBe('completed');
    expect(progress).toEqual(['queued', 'parsing', 'completed']);
    expect((await client.parse(createNodeRequest(files))).snapshot.loaded).toEqual(['ONE-MIB', 'TWO-MIB']);
    expect(workers).toHaveLength(1);
    await client.shutdown();
  });

  it('cancels an active job without mutating it into a retry', async () => {
    const worker = new FakeNodeWorker();
    worker.onPost = (message, current) => {
      if (message.type !== 'cancel') return;
      void parseToSnapshot(files, {}, undefined, () => true).then((snapshot) => {
        current.emitMessage({ type: 'result', jobId: message.jobId, result: { protocolVersion: 1, snapshot } });
      });
    };
    const client = createNodeParserClient({ poolSize: 1, workerFactory: () => worker });
    const job = client.parse(createNodeRequest(files));
    await Promise.resolve();
    const handle = client.submit(createNodeRequest(files));
    handle.cancel('user');
    expect((await handle.promise).snapshot.progress.stage).toBe('cancelled');
    expect(worker.posted.filter((message) => message.type === 'parse')).toHaveLength(1);
    job.then(() => undefined, () => undefined);
    await client.shutdown();
  });

  it('fails a crashed job, replaces the worker, and does not rerun it', async () => {
    const workers: FakeNodeWorker[] = [];
    const client = createNodeParserClient({
      poolSize: 1,
      workerFactory: () => {
        const worker = new FakeNodeWorker();
        const isReplacement = workers.length > 0;
        workers.push(worker);
        if (isReplacement) worker.onPost = (message, current) => {
          if (message.type === 'parse') void successfulResult(message.request).then((result) => current.emitMessage({ type: 'result', jobId: message.jobId, result }));
        };
        return worker;
      },
    });
    const failed = client.parse(createNodeRequest(files));
    workers[0]!.emitError(new Error('hostile worker input'));
    await expect(failed).rejects.toMatchObject({ code: 'PARSER_WORKER_CRASHED' });
    expect(workers[0]!.posted.filter((message) => message.type === 'parse')).toHaveLength(1);
    const replacement = client.parse(createNodeRequest(files));
    expect((await replacement).snapshot.progress.stage).toBe('completed');
    expect(workers).toHaveLength(2);
    await client.shutdown();
  });

  it('times out, ignores stale completion from the retired worker, and serves the next job', async () => {
    const ready = await successfulResult(createNodeRequest(files));
    const workers: FakeNodeWorker[] = [];
    const client = createNodeParserClient({
      poolSize: 1,
      timeoutMs: 5,
      workerFactory: () => {
        const worker = new FakeNodeWorker();
        const isReplacement = workers.length > 0;
        workers.push(worker);
        if (isReplacement) worker.onPost = (message, current) => {
          if (message.type === 'parse') current.emitMessage({ type: 'result', jobId: message.jobId, result: ready });
        };
        return worker;
      },
    });
    const timedOut = client.parse(createNodeRequest(files));
    await expect(timedOut).rejects.toMatchObject({ code: 'PARSER_WORKER_TIMEOUT' });
    workers[0]!.emitMessage({ type: 'result', jobId: 'parser-job-1', result: ready });
    const next = client.parse(createNodeRequest(files));
    await expect(next).resolves.toMatchObject({ snapshot: { progress: { stage: 'completed' } } });
    expect(workers).toHaveLength(2);
    await client.shutdown();
  });

  it('rejects active jobs on shutdown', async () => {
    const worker = new FakeNodeWorker();
    const client = createNodeParserClient({ poolSize: 1, workerFactory: () => worker });
    const job = client.parse(createNodeRequest(files));
    await client.shutdown();
    await expect(job).rejects.toMatchObject({ code: 'PARSER_SHUTDOWN' });
    expect(worker.terminated).toBe(true);
  });
});

describe('browser parser worker client', () => {
  it('uses one reusable worker and preserves progress ordering', async () => {
    const workers: FakeWebWorker[] = [];
    const client = createWebParserClient({
      workerFactory: () => {
        const worker = new FakeWebWorker();
        workers.push(worker);
        worker.onPost = (message, current) => {
          if (message.type !== 'parse') return;
          void successfulResult(message.request).then((result) => {
            current.emitMessage({ type: 'progress', jobId: message.jobId, progress: { protocolVersion: 1, inputHash: message.request.inputHash, progress: { stage: 'queued', completed: 0, total: files.length } } });
            current.emitMessage({ type: 'progress', jobId: message.jobId, progress: { protocolVersion: 1, inputHash: message.request.inputHash, progress: { stage: 'parsing', completed: files.length, total: files.length } } });
            current.emitMessage({ type: 'progress', jobId: message.jobId, progress: { protocolVersion: 1, inputHash: message.request.inputHash, progress: result.snapshot.progress } });
            current.emitMessage({ type: 'result', jobId: message.jobId, result });
          });
        };
        return worker;
      },
    });
    const progress: string[] = [];
    const request = createWebRequest(files);
    await expect(client.parse(request, { onProgress: (value) => progress.push(value.stage) })).resolves.toMatchObject({ snapshot: { progress: { stage: 'completed' } } });
    await expect(client.parse(createWebRequest(files))).resolves.toMatchObject({ snapshot: { loaded: ['ONE-MIB', 'TWO-MIB'] } });
    expect(progress).toEqual(['queued', 'parsing', 'completed']);
    expect(workers).toHaveLength(1);
    await client.shutdown();
  });

  it('fails a crash, retires the worker, and does not silently retry', async () => {
    const workers: FakeWebWorker[] = [];
    const client = createWebParserClient({
      workerFactory: () => {
        const worker = new FakeWebWorker();
        const isReplacement = workers.length > 0;
        workers.push(worker);
        if (isReplacement) worker.onPost = (message, current) => {
          if (message.type === 'parse') void successfulResult(message.request).then((result) => current.emitMessage({ type: 'result', jobId: message.jobId, result }));
        };
        return worker;
      },
    });
    const failed = client.parse(createWebRequest(files));
    workers[0]!.emitError(new Error('crashed'));
    await expect(failed).rejects.toMatchObject({ code: 'PARSER_WORKER_CRASHED' });
    expect(workers[0]!.posted.filter((message) => message.type === 'parse')).toHaveLength(1);
    await expect(client.parse(createWebRequest(files))).resolves.toMatchObject({ snapshot: { progress: { stage: 'completed' } } });
    expect(workers).toHaveLength(2);
    await client.shutdown();
  });

  it('times out and ignores a stale completion from the old worker', async () => {
    const ready = await successfulResult(createWebRequest(files));
    const workers: FakeWebWorker[] = [];
    const client = createWebParserClient({
      timeoutMs: 5,
      workerFactory: () => {
        const worker = new FakeWebWorker();
        const isReplacement = workers.length > 0;
        workers.push(worker);
        if (isReplacement) worker.onPost = (message, current) => {
          if (message.type === 'parse') current.emitMessage({ type: 'result', jobId: message.jobId, result: ready });
        };
        return worker;
      },
    });
    const timedOut = client.parse(createWebRequest(files));
    await expect(timedOut).rejects.toMatchObject({ code: 'PARSER_WORKER_TIMEOUT' });
    workers[0]!.emitMessage({ type: 'result', jobId: 'parser-job-1', result: ready });
    await expect(client.parse(createWebRequest(files))).resolves.toMatchObject({ snapshot: { progress: { stage: 'completed' } } });
    expect(workers).toHaveLength(2);
    await client.shutdown();
  });

  it('cancels queued work and rejects active work during shutdown', async () => {
    const worker = new FakeWebWorker();
    worker.onPost = (message, current) => {
      if (message.type === 'cancel') void parseToSnapshot(files, {}, undefined, () => true).then((snapshot) => current.emitMessage({ type: 'result', jobId: message.jobId, result: { protocolVersion: 1, snapshot } }));
    };
    const client = createWebParserClient({ workerFactory: () => worker });
    const active = client.parse(createWebRequest(files));
    await Promise.resolve();
    const queued = client.submit(createWebRequest(files));
    queued.cancel('user');
    await expect(queued.promise).resolves.toMatchObject({ snapshot: { progress: { stage: 'cancelled' } } });
    await client.shutdown();
    await expect(active).rejects.toMatchObject({ code: 'PARSER_SHUTDOWN' });
  });
});
