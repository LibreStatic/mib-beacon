import { describe, expect, it, vi } from 'vitest';
import {
  canEditNatively,
  editorSnapshotFromWorkspace,
  isUncertainSaveError,
  MibEditorModel,
  NATIVE_MIB_EDITOR_MAX_BYTES,
} from './editor-types';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

describe('MibEditorModel', () => {
  const initial = {
    confirmedText: 'confirmed',
    confirmedRevision: 3,
    draftText: 'confirmed',
    draftRevision: 3,
    savedText: 'confirmed',
    state: 'confirmed' as const,
  };

  it('keeps newer edits when an older autosave resolves first', async () => {
    const saves = [deferred<{ draftRevision: number }>(), deferred<{ draftRevision: number }>()];
    const saveDraft = vi
      .fn()
      .mockImplementationOnce(() => saves[0]!.promise)
      .mockImplementationOnce(() => saves[1]!.promise);
    const model = new MibEditorModel(initial, { saveDraft }, 10_000);

    model.edit('first');
    const first = model.flush();
    model.edit('second');
    saves[0]!.resolve({ draftRevision: 4 });
    await first;
    expect(model.snapshot()).toMatchObject({
      draftText: 'second',
      draftRevision: 4,
      state: 'queued',
    });

    const second = model.flush();
    saves[1]!.resolve({ draftRevision: 5 });
    await second;
    expect(model.snapshot()).toMatchObject({
      draftText: 'second',
      draftRevision: 5,
      state: 'success',
    });
    expect(saveDraft).toHaveBeenNthCalledWith(1, 'first', 3);
    expect(saveDraft).toHaveBeenNthCalledWith(2, 'second', 4);
    model.dispose();
  });

  it('reverts authoritative failures but keeps uncertain/conflict drafts visible', async () => {
    const saveDraft = vi
      .fn()
      .mockRejectedValueOnce(Object.assign(new Error('rejected'), { code: 'VALIDATION' }));
    const model = new MibEditorModel(initial, { saveDraft }, 10_000);
    model.edit('invalid');
    await model.flush();
    expect(model.snapshot()).toMatchObject({
      draftText: 'confirmed',
      state: 'error',
      error: 'rejected',
    });

    const uncertain = new MibEditorModel(
      initial,
      {
        saveDraft: vi.fn().mockRejectedValue(new Error('connection lost')),
      },
      10_000,
    );
    uncertain.edit('remote draft');
    await uncertain.flush();
    expect(uncertain.snapshot()).toMatchObject({ draftText: 'remote draft', state: 'uncertain' });
    uncertain.reconcile({ draftRevision: 4 }, 'different remote draft');
    expect(uncertain.snapshot()).toMatchObject({
      draftText: 'remote draft',
      state: 'conflict',
      draftRevision: 4,
    });
    model.dispose();
    uncertain.dispose();
  });

  it('does not replace a newer draft when an older authoritative save fails', async () => {
    const first = deferred<{ draftRevision: number }>();
    const saveDraft = vi.fn().mockImplementationOnce(() => first.promise);
    const model = new MibEditorModel(initial, { saveDraft }, 10_000);

    model.edit('first');
    const saving = model.flush();
    model.edit('second');
    first.reject(Object.assign(new Error('invalid first draft'), { code: 'VALIDATION' }));
    await saving;

    expect(model.snapshot()).toMatchObject({
      draftText: 'second',
      state: 'queued',
      error: 'invalid first draft',
    });
    model.dispose();
  });

  it('serializes discard behind an in-flight save and reconciles an uncertain submission', async () => {
    const save = deferred<{ draftRevision: number }>();
    const saveDraft = vi.fn().mockImplementationOnce(() => save.promise);
    const model = new MibEditorModel(initial, { saveDraft }, 10_000);
    model.edit('in flight');
    const saving = model.flush();
    model.discardDraft();
    expect(model.snapshot()).toMatchObject({ draftText: 'confirmed', state: 'queued' });
    save.resolve({ draftRevision: 4 });
    await saving;
    expect(model.snapshot()).toMatchObject({ draftText: 'confirmed', state: 'queued' });

    const uncertain = new MibEditorModel(
      initial,
      {
        saveDraft: vi.fn().mockRejectedValue(new Error('connection lost')),
      },
      10_000,
    );
    uncertain.edit('submitted remotely');
    await uncertain.flush();
    expect(uncertain.reconcile({ draftRevision: 4 }, 'submitted remotely')).toMatchObject({
      draftText: 'submitted remotely',
      draftRevision: 4,
      state: 'success',
    });
    model.dispose();
    uncertain.dispose();
  });

  it('sends text that autosave still holds when the document is left', async () => {
    const saveDraft = vi.fn().mockResolvedValue({ draftRevision: 4 });
    const model = new MibEditorModel(initial, { saveDraft }, 10_000);
    const listener = vi.fn();
    model.subscribe(listener);
    model.edit('last words');
    listener.mockClear();
    await expect(model.close()).resolves.toBe(true);
    expect(saveDraft).toHaveBeenCalledExactlyOnceWith('last words', 3);
    expect(listener).not.toHaveBeenCalled();
  });

  it('sends newer text after the save in flight when the document is left', async () => {
    const first = deferred<{ draftRevision: number }>();
    const saveDraft = vi
      .fn()
      .mockImplementationOnce(() => first.promise)
      .mockResolvedValueOnce({ draftRevision: 5 });
    const model = new MibEditorModel(initial, { saveDraft }, 10_000);
    model.edit('first');
    void model.flush();
    model.edit('second');
    const closed = model.close();
    first.resolve({ draftRevision: 4 });
    await expect(closed).resolves.toBe(true);
    expect(saveDraft.mock.calls).toEqual([
      ['first', 3],
      ['second', 4],
    ]);
  });

  it('reports a last save that fails and stays quiet without pending text', async () => {
    const saveDraft = vi.fn().mockRejectedValue(new Error('offline'));
    const model = new MibEditorModel(initial, { saveDraft }, 10_000);
    await expect(model.close()).resolves.toBe(true);
    expect(saveDraft).not.toHaveBeenCalled();
    model.edit('lost');
    await expect(model.close()).resolves.toBe(false);

    const rejected = deferred<{ draftRevision: number }>();
    const inFlight = new MibEditorModel(initial, { saveDraft: () => rejected.promise }, 10_000);
    inFlight.edit('refused');
    void inFlight.flush();
    const closed = inFlight.close();
    rejected.reject(Object.assign(new Error('too large'), { code: 'INVALID_INPUT' }));
    await expect(closed).resolves.toBe(false);
  });

  it('enforces the native size cap and preserves the confirmed/draft split', () => {
    expect(canEditNatively('a'.repeat(NATIVE_MIB_EDITOR_MAX_BYTES))).toMatchObject({
      allowed: true,
    });
    expect(canEditNatively('a'.repeat(NATIVE_MIB_EDITOR_MAX_BYTES + 1))).toMatchObject({
      allowed: false,
    });
    expect(
      editorSnapshotFromWorkspace(
        { draftRevision: 2, dirty: true } as never,
        { revision: 1, text: 'confirmed' } as never,
        { revision: 2, text: 'draft' } as never,
      ),
    ).toMatchObject({
      confirmedText: 'confirmed',
      draftText: 'draft',
      confirmedRevision: 1,
      draftRevision: 2,
    });
    expect(
      editorSnapshotFromWorkspace({ draftRevision: 1, dirty: true } as never, null, {
        revision: 1,
        text: '',
      } as never).state,
    ).toBe('dirty');
  });
});

describe('MibEditorModel against the saved server draft', () => {
  function harness() {
    const saved: string[] = [];
    let revision = 1;
    const model = new MibEditorModel(
      {
        confirmedText: 'A',
        confirmedRevision: 1,
        draftText: 'A',
        draftRevision: 1,
        savedText: 'A',
        state: 'confirmed',
      },
      {
        saveDraft: async (text) => {
          saved.push(text);
          return { draftRevision: ++revision };
        },
      },
      60_000,
    );
    return { model, saved };
  }

  it('persists a discard after the discarded text was already saved', async () => {
    const { model, saved } = harness();
    model.edit('B');
    await model.flush();
    expect(model.discardDraft().state).toBe('queued');
    expect((await model.flush()).state).toBe('confirmed');
    expect(saved).toEqual(['B', 'A']);
    model.dispose();
  });

  it('persists typing back to the confirmed text', async () => {
    const { model, saved } = harness();
    model.edit('B');
    await model.flush();
    expect(model.edit('A').state).toBe('queued');
    await model.flush();
    expect(saved).toEqual(['B', 'A']);
    model.dispose();
  });
});

it('treats a dropped appliance connection as an uncertain outcome, not a rejection', () => {
  expect(isUncertainSaveError({ code: 'SOCKET_ERROR' })).toBe(true);
  expect(isUncertainSaveError({ code: 'CONTENT_VALIDATION_FAILED' })).toBe(false);
});
