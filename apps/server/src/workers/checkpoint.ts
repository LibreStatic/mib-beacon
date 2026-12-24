import { createHash } from 'node:crypto';

import { isTenantUuid } from '@mibbeacon/control-plane';

export const DEFAULT_CHECKPOINT_CHUNK_BYTES = 64 * 1024;
export const DEFAULT_CHECKPOINT_MAX_BYTES = 256 * 1024 * 1024;
/** Upper bound a caller may raise the limit to. */
export const CHECKPOINT_BYTES_CEILING = 16 * 1024 * 1024 * 1024;

export interface CheckpointChunk {
  readonly offset: number;
  readonly data: Uint8Array;
  readonly done: boolean;
}

/** Worker-side seam: the worker owns the consistent SQLite boundary. */
export interface CheckpointWorker {
  quiesce(deadlineAt: number): Promise<void>;
  readChunk(offset: number, limit: number, deadlineAt: number): Promise<CheckpointChunk>;
  /** The worker may provide its own digest; the coordinator verifies metadata only. */
  digest?(): Promise<string>;
  resume(): Promise<void>;
}

export interface CheckpointOptions {
  readonly tenantId: string;
  readonly deadlineAt: number;
  readonly chunkBytes?: number;
  readonly maxBytes?: number;
  readonly onChunk: (chunk: Uint8Array, offset: number) => Promise<void> | void;
  readonly now?: () => number;
}

export interface CheckpointResult {
  readonly tenantId: string;
  readonly bytes: number;
  readonly sha256: string;
  readonly workerDigest?: string;
}

export class CheckpointError extends Error {
  constructor(readonly code: 'INVALID_INPUT' | 'TIMEOUT' | 'FAILED' | 'INVALID_CHUNK', message: string) {
    super(message);
    this.name = 'CheckpointError';
  }
}

/**
 * Coordinates a worker-owned consistent checkpoint and bounded chunk stream.
 * It never opens a tenant path in the control-plane process.
 */
export async function streamTenantCheckpoint(worker: CheckpointWorker, options: CheckpointOptions): Promise<CheckpointResult> {
  if (!isTenantUuid(options.tenantId) || !Number.isFinite(options.deadlineAt) || options.deadlineAt <= 0) {
    throw new CheckpointError('INVALID_INPUT', 'Checkpoint tenant and deadline are invalid.');
  }
  const chunkBytes = positiveBound(options.chunkBytes ?? DEFAULT_CHECKPOINT_CHUNK_BYTES, DEFAULT_CHECKPOINT_MAX_BYTES);
  const maxBytes = positiveBound(options.maxBytes ?? DEFAULT_CHECKPOINT_MAX_BYTES, CHECKPOINT_BYTES_CEILING);
  const now = options.now ?? (() => Date.now());
  await bounded(() => worker.quiesce(options.deadlineAt), options.deadlineAt, now);
  try {
    const hash = createHash('sha256');
    let offset = 0;
    while (true) {
      const chunk = await bounded(() => worker.readChunk(offset, chunkBytes, options.deadlineAt), options.deadlineAt, now);
      if (!Number.isSafeInteger(chunk.offset) || chunk.offset !== offset || !(chunk.data instanceof Uint8Array) || chunk.data.byteLength > chunkBytes) {
        throw new CheckpointError('INVALID_CHUNK', 'Worker returned an invalid checkpoint chunk.');
      }
      if (offset + chunk.data.byteLength > maxBytes) throw new CheckpointError('INVALID_CHUNK', 'Checkpoint exceeds the configured size limit.');
      if (chunk.data.byteLength > 0) {
        hash.update(chunk.data);
        await options.onChunk(Buffer.from(chunk.data), offset);
        offset += chunk.data.byteLength;
      }
      if (chunk.done) {
        const workerDigest = worker.digest ? await bounded(() => worker.digest!(), options.deadlineAt, now) : undefined;
        const sha256 = hash.digest('hex');
        if (workerDigest !== undefined && workerDigest !== sha256) throw new CheckpointError('FAILED', 'Worker checkpoint digest does not match the streamed content.');
        return { tenantId: options.tenantId, bytes: offset, sha256, ...(workerDigest ? { workerDigest } : {}) };
      }
      if (chunk.data.byteLength === 0) throw new CheckpointError('INVALID_CHUNK', 'Worker checkpoint did not advance or finish.');
    }
  } catch (error) {
    if (error instanceof CheckpointError) throw error;
    throw new CheckpointError('FAILED', 'Tenant checkpoint failed before a consistent snapshot completed.');
  } finally {
    try {
      await bounded(() => worker.resume(), options.deadlineAt, now);
    } catch {
      // The original checkpoint error remains authoritative; callers must mark
      // the tenant state uncertain if the worker cannot resume before deadline.
    }
  }
}

async function bounded<T>(operation: () => Promise<T>, deadlineAt: number, now: () => number): Promise<T> {
  const remaining = Math.max(0, deadlineAt - now());
  if (remaining === 0) throw new CheckpointError('TIMEOUT', 'Tenant checkpoint exceeded its deadline.');
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new CheckpointError('TIMEOUT', 'Tenant checkpoint exceeded its deadline.')), remaining);
  });
  try {
    return await Promise.race([operation(), timeout]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

function positiveBound(value: number, max: number): number {
  if (!Number.isSafeInteger(value) || value <= 0 || value > max) throw new CheckpointError('INVALID_INPUT', 'Checkpoint size limits are invalid.');
  return value;
}
