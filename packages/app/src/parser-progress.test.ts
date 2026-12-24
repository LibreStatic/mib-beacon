import { describe, expect, it, vi } from 'vitest';
import {
  acceptParserProgressEvent,
  beginParserProgress,
  getParserProgressSnapshot,
  subscribeParserProgress,
  stageAcquiredFileImport,
  type ParserWorkerClientLike,
} from './file-import';
import type { ParserSnapshot } from '../../smi/src/worker/protocol';

const source = {
  id: 'one',
  name: 'one.mib',
  relativePath: 'one.mib',
  bytes: new TextEncoder().encode(
    'ONE-MIB DEFINITIONS ::= BEGIN\noneRoot OBJECT IDENTIFIER ::= { iso 424242 }\nEND',
  ),
};

function snapshotFor(name: string): ParserSnapshot {
  return {
    protocolVersion: 1,
    hashAlgorithm: 'fnv1a-64',
    inputHash: 'unused-by-test-client',
    files: [{ name, content: '' }],
    normalizedFiles: [{ name, content: '' }],
    loaded: ['ONE-MIB'],
    parsedFiles: [{ name, status: 'ok', modules: ['ONE-MIB'], diagnostics: [] }],
    diagnostics: [],
    symbols: [],
    tables: [],
    imports: [],
    progress: { stage: 'completed', completed: 1, total: 1, file: name },
    errors: [],
  };
}

describe('app parser progress contract', () => {
  it('keeps stages ordered and rejects stale or regressing events', () => {
    const handle = beginParserProgress(2, 'worker');
    expect(handle.publish({ stage: 'parsing', completed: 1, total: 2 })).toBe(true);
    expect(handle.publish({ stage: 'applying', completed: 2, total: 2 })).toBe(true);
    expect(handle.publish({ stage: 'parsing', completed: 2, total: 2 })).toBe(false);
    expect(
      acceptParserProgressEvent({
        handleId: 'parser-import-stale',
        sequence: 100,
        stage: 'completed',
        completed: 2,
        total: 2,
      }),
    ).toBe(false);
    expect(handle.complete()).toBe(true);
    expect(getParserProgressSnapshot()).toMatchObject({
      stage: 'completed',
      completed: 2,
      total: 2,
      mode: 'worker',
      confirmedCatalogVisible: true,
    });
  });

  it('acknowledges cancellation and forwards it to the worker without applying anything', () => {
    const cancel = vi.fn();
    const handle = beginParserProgress(1, 'worker');
    handle.attachCancellation(cancel);
    expect(handle.cancel('user stopped')).toBe(true);
    expect(cancel).toHaveBeenCalledWith('user stopped');
    expect(handle.isCancelled()).toBe(true);
    expect(getParserProgressSnapshot()).toMatchObject({
      stage: 'cancelled',
      message: 'user stopped',
      confirmedCatalogVisible: true,
    });
    expect(handle.publish({ stage: 'parsing', completed: 1, total: 1 })).toBe(false);
  });

  it('uses the reusable worker for a safe review and reaches applying before terminal', async () => {
    const stages: string[] = [];
    const parserWorker: ParserWorkerClientLike = {
      parseFiles: (_files, options) => ({
        cancel: vi.fn(),
        promise: Promise.resolve().then(() => {
          options?.onProgress?.({ stage: 'queued', completed: 0, total: 1 });
          options?.onProgress?.({ stage: 'parsing', completed: 1, total: 1, file: 'one.mib' });
          return { snapshot: snapshotFor('one.mib') };
        }),
      }),
    };
    const unsubscribe = subscribeParserProgress(() =>
      stages.push(getParserProgressSnapshot().stage ?? 'idle'),
    );
    const review = await stageAcquiredFileImport(
      { status: 'selected', files: [source] },
      [],
      async () => null,
      { parserWorkerClient: parserWorker },
    );
    unsubscribe();
    expect(review.files[0]?.modules).toEqual(['ONE-MIB']);
    expect(stages).toEqual(expect.arrayContaining(['queued', 'parsing', 'applying', 'completed']));
    expect(getParserProgressSnapshot()).toMatchObject({ stage: 'completed', mode: 'worker' });
  });

  it('falls back to the isolated direct review when the worker is unavailable', async () => {
    const review = await stageAcquiredFileImport(
      { status: 'selected', files: [source] },
      [],
      async () => null,
      { parserWorkerClient: null },
    );
    expect(review.files[0]?.modules).toEqual(['ONE-MIB']);
    expect(getParserProgressSnapshot()).toMatchObject({
      stage: 'completed',
      mode: 'fallback',
      confirmedCatalogVisible: true,
    });
  });
});
