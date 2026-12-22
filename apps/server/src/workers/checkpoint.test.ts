import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';

import { CheckpointError, streamTenantCheckpoint, type CheckpointChunk, type CheckpointWorker } from './checkpoint';

const tenantId = '00000000-0000-4000-8000-000000000001';

class FakeCheckpointWorker implements CheckpointWorker {
  readonly chunks: Uint8Array[] = [Buffer.from('hello '), Buffer.from('tenant')];
  quiesced = false;
  resumed = false;
  offset = 0;

  async quiesce(): Promise<void> { this.quiesced = true; }
  async readChunk(offset: number, limit: number): Promise<CheckpointChunk> {
    const data = this.chunks[offset === 0 ? 0 : 1] ?? Buffer.alloc(0);
    const sliced = data.subarray(0, limit);
    const done = offset + sliced.byteLength >= this.chunks.reduce((total, chunk) => total + chunk.byteLength, 0);
    this.offset = offset + sliced.byteLength;
    return { offset, data: sliced, done };
  }
  async digest(): Promise<string> {
    return createHash('sha256').update(Buffer.concat(this.chunks.map(chunk => Buffer.from(chunk)))).digest('hex');
  }
  async resume(): Promise<void> { this.resumed = true; }
}

describe('tenant checkpoint coordinator', () => {
  it('streams only after worker quiesce, hashes bounded chunks, and resumes', async () => {
    const worker = new FakeCheckpointWorker();
    const chunks: string[] = [];
    const result = await streamTenantCheckpoint(worker, {
      tenantId,
      deadlineAt: Date.now() + 500,
      chunkBytes: 64,
      onChunk: chunk => chunks.push(Buffer.from(chunk).toString('utf8')),
    });
    expect(worker.quiesced).toBe(true);
    expect(worker.resumed).toBe(true);
    expect(chunks).toEqual(['hello ', 'tenant']);
    expect(result.bytes).toBe(12);
    expect(result.sha256).toBe(result.workerDigest);
  });

  it('rejects malformed or oversized worker chunks and still attempts resume', async () => {
    const worker: CheckpointWorker = {
      async quiesce() {},
      async readChunk() { return { offset: 0, data: Buffer.from('12345'), done: true }; },
      async resume() { resumed = true; },
    };
    let resumed = false;
    await expect(streamTenantCheckpoint(worker, {
      tenantId,
      deadlineAt: Date.now() + 500,
      chunkBytes: 2,
      maxBytes: 2,
      onChunk: () => undefined,
    })).rejects.toThrowError(CheckpointError);
    expect(resumed).toBe(true);
  });

  it('does not start a checkpoint after its deadline', async () => {
    let quiesced = false;
    const worker: CheckpointWorker = {
      async quiesce() { quiesced = true; },
      async readChunk() { return { offset: 0, data: Buffer.alloc(0), done: true }; },
      async resume() {},
    };
    await expect(streamTenantCheckpoint(worker, { tenantId, deadlineAt: 0, onChunk: () => undefined })).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    expect(quiesced).toBe(false);
  });
});
