import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { nodeStorageFactory } from '@mibbeacon/transport/node';
import { runMigrations } from './migrate';
import {
  MibWorkspaceRevisionConflictError,
  MibWorkspaceStore,
  sha256Utf8,
} from './mib-workspace-store';

function fixture(path = ':memory:') {
  const db = nodeStorageFactory.open(path);
  runMigrations(db);
  let id = 0;
  let clock = 1_700_000_000_000;
  const store = new MibWorkspaceStore(
    db,
    () => clock++,
    (prefix) => `${prefix}-${++id}`,
  );
  return { db, store };
}

describe('MibWorkspaceStore', () => {
  it('creates and clones UTF-8 source with immutable revision metadata', () => {
    const { db, store } = fixture();
    const text = 'MODULE-IDENTITY ::= BEGIN\n  -- café 日本語\nEND';
    const document = store.create({
      title: '  Uploaded source  ',
      moduleName: 'EXAMPLE-MIB',
      source: 'upload',
      text,
      originMetadata: { fileName: 'example.mib', byteLength: 54 },
      parseMetadata: { state: 'success', moduleName: 'EXAMPLE-MIB' },
      baseModuleHash: 'catalog-sha',
    });

    expect(document).toEqual({
      id: 'workspace-1',
      moduleName: 'EXAMPLE-MIB',
      title: 'Uploaded source',
      source: 'upload',
      baseModuleHash: 'catalog-sha',
      confirmedRevision: 0,
      draftRevision: 1,
      dirty: true,
      createdAt: 1_700_000_000_000,
      updatedAt: 1_700_000_000_000,
    });
    expect(store.getDraft(document.id)).toMatchObject({
      documentId: document.id,
      revision: 1,
      text,
      textUtf8: text,
      sha256: sha256Utf8(text),
      origin: { source: 'upload', fileName: 'example.mib', byteLength: 54 },
      parse: { state: 'success', moduleName: 'EXAMPLE-MIB' },
      operation: 'create',
      createdAt: 1_700_000_000_000,
    });

    const clone = store.clone(document.id, { title: 'Cloned source' });
    expect(clone).toMatchObject({
      id: 'workspace-2',
      title: 'Cloned source',
      source: 'catalog-clone',
      moduleName: 'EXAMPLE-MIB',
      baseModuleHash: 'catalog-sha',
      confirmedRevision: 0,
      draftRevision: 1,
    });
    expect(store.getDraft(clone.id)).toMatchObject({
      text,
      sha256: sha256Utf8(text),
      origin: { source: 'catalog-clone', clonedFrom: document.id },
      parse: { state: 'success' },
      operation: 'clone',
    });
    expect(store.getConfirmed(document.id)).toBeNull();
    db.close();
  });

  it('requires the last draft revision and exposes current metadata on conflict', () => {
    const { db, store } = fixture();
    const document = store.create({ title: 'Draft', source: 'blank' });
    expect(() => store.saveDraft(document.id, { text: 'missing token' })).toThrow(
      /expected draftRevision/i,
    );

    const saved = store.autosaveDraft(document.id, {
      text: 'first draft',
      expectedDraftRevision: 1,
      parse: { state: 'pending' },
    });
    expect(saved).toMatchObject({ draftRevision: 2, dirty: true });
    expect(store.getDraft(document.id)).toMatchObject({
      revision: 2,
      text: 'first draft',
      parse: { state: 'pending' },
      operation: 'autosave',
    });

    let failure: unknown;
    try {
      store.saveDraft(document.id, 'stale draft', 1);
    } catch (error) {
      failure = error;
    }
    expect(failure).toBeInstanceOf(MibWorkspaceRevisionConflictError);
    expect(failure).toMatchObject({
      code: 'WORKSPACE_REVISION_CONFLICT',
      currentDraftRevision: 2,
      current: { id: document.id, draftRevision: 2, dirty: true },
    });
    expect(store.getDraft(document.id)?.text).toBe('first draft');
    db.close();
  });

  it('confirms only the current draft after external activation and preserves its revision', () => {
    const { db, store } = fixture();
    const document = store.create({ title: 'Confirm', source: 'blank', text: 'valid source' });

    const confirmed = store.confirm(document.id, document.draftRevision, 'active-hash');
    expect(confirmed).toMatchObject({
      id: document.id,
      confirmedRevision: 1,
      draftRevision: 1,
      baseModuleHash: 'active-hash',
      dirty: false,
    });
    expect(store.getConfirmed(document.id)).toMatchObject({ revision: 1, text: 'valid source' });

    expect(() => store.confirm(document.id, 0, 'stale-hash')).toThrow(
      /WORKSPACE_REVISION_CONFLICT|changed from the expected/i,
    );
    expect(store.get(document.id)).toMatchObject({
      confirmedRevision: 1,
      baseModuleHash: 'active-hash',
      dirty: false,
    });
    db.close();
  });

  it('restores and undoes by appending immutable revisions with CAS protection', () => {
    const { db, store } = fixture();
    const document = store.create({ title: 'History', source: 'blank', text: 'zero' });
    const second = store.saveDraft(document.id, 'one', 1);
    const third = store.saveDraft(document.id, 'two', second.draftRevision);

    const restored = store.restore(document.id, 1, third.draftRevision);
    expect(restored.draftRevision).toBe(4);
    expect(store.getDraft(document.id)).toMatchObject({
      revision: 4,
      text: 'zero',
      sha256: sha256Utf8('zero'),
      operation: 'restore',
    });

    const undone = store.undo(document.id, restored.draftRevision);
    expect(undone.draftRevision).toBe(5);
    expect(store.getDraft(document.id)).toMatchObject({
      revision: 5,
      text: 'two',
      operation: 'undo',
    });
    expect(
      store
        .history(document.id)
        .map(({ revision, text, operation }) => ({ revision, text, operation })),
    ).toEqual([
      { revision: 1, text: 'zero', operation: 'create' },
      { revision: 2, text: 'one', operation: 'autosave' },
      { revision: 3, text: 'two', operation: 'autosave' },
      { revision: 4, text: 'zero', operation: 'restore' },
      { revision: 5, text: 'two', operation: 'undo' },
    ]);
    expect(() => store.restore(document.id, 1, third.draftRevision)).toThrow(
      /WORKSPACE_REVISION_CONFLICT|changed from the expected/i,
    );
    db.close();
  });

  it('recovers drafts after reopening the same SQLite database and deletes all history', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'mibbeacon-workspace-'));
    const path = join(directory, 'workspace.sqlite');
    const first = fixture(path);
    const document = first.store.create({
      title: 'Persistent',
      source: 'upload',
      text: 'persisted draft',
      origin: { fileName: 'persisted.mib' },
    });
    first.store.saveDraft(document.id, 'latest draft', 1);
    first.db.close();

    const restarted = fixture(path);
    expect(restarted.store.recover(document.id)).toMatchObject({
      document: { id: document.id, draftRevision: 2, dirty: true },
      draft: { revision: 2, text: 'latest draft', origin: { source: 'upload' } },
    });
    expect(restarted.store.recover()).toHaveLength(1);
    restarted.store.delete(document.id);
    expect(restarted.store.get(document.id)).toBeNull();
    expect(restarted.store.history(document.id)).toEqual([]);
    restarted.db.close();
  });

  it('prunes old revisions to the latest thirty without changing the draft pointer', () => {
    const { db, store } = fixture();
    const document = store.create({ title: 'Pruned', source: 'blank', text: 'revision-1' });
    let revision = document.draftRevision;
    for (let index = 2; index <= 36; index += 1) {
      revision = store.autosaveDraft(document.id, `revision-${index}`, revision).draftRevision;
    }

    const history = store.history(document.id);
    expect(history).toHaveLength(30);
    expect(history[0]).toMatchObject({ revision: 7, text: 'revision-7' });
    expect(history.at(-1)).toMatchObject({ revision: 36, text: 'revision-36' });
    expect(store.get(document.id)).toMatchObject({ draftRevision: revision });
    expect(store.getDraft(document.id)).toMatchObject({ revision: 36, text: 'revision-36' });
    expect(store.getRevision(document.id, 1)).toBeNull();
    expect(() => store.restore(document.id, 1, revision)).toThrow(/does not exist/);
    db.close();
  });

  it('retains an older confirmed baseline while pruning draft history', () => {
    const { db, store } = fixture();
    const document = store.create({
      title: 'Confirmed baseline',
      source: 'blank',
      text: 'baseline',
    });
    store.confirm(document.id, document.draftRevision, 'baseline-hash');
    let revision = document.draftRevision;
    for (let index = 2; index <= 36; index += 1) {
      revision = store.autosaveDraft(document.id, `revision-${index}`, revision).draftRevision;
    }

    const history = store.history(document.id);
    expect(history).toHaveLength(31);
    expect(history[0]).toMatchObject({ revision: 1, text: 'baseline' });
    expect(history[1]).toMatchObject({ revision: 7, text: 'revision-7' });
    expect(history.at(-1)).toMatchObject({ revision: 36, text: 'revision-36' });
    expect(store.getConfirmed(document.id)).toMatchObject({ revision: 1, text: 'baseline' });
    expect(store.get(document.id)).toMatchObject({
      confirmedRevision: 1,
      draftRevision: revision,
      dirty: true,
    });
    db.close();
  });

  it('hashes exact UTF-8 bytes with the standard SHA-256 vectors', () => {
    expect(sha256Utf8('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(sha256Utf8('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
    expect(sha256Utf8('café 日本語')).toBe(
      'cb41d6c36fe0e3cdeb63ecf533d73e7ff6f91255adf6839f75ab54faa85c11a9',
    );
  });
});

describe('MibWorkspaceStore retention and pending state', () => {
  function open() {
    const db = nodeStorageFactory.open(':memory:');
    runMigrations(db);
    return { db, store: new MibWorkspaceStore(db) };
  }

  it('keeps only the requested number of revisions, within 5 and 30', () => {
    const { db, store } = open();
    const { id } = store.create({ title: 'R', source: 'blank', text: '0' });
    const save = (revision: number, revisionRetention: number) =>
      store.saveDraft(id, {
        text: String(revision),
        expectedDraftRevision: revision,
        revisionRetention,
      });
    for (let revision = 1; revision < 12; revision += 1) save(revision, 30);
    save(12, 1);
    expect(store.history(id).map(({ revision }) => revision)).toEqual([9, 10, 11, 12, 13]);
    db.close();
  });

  it('is clean again when the draft returns to the activated text', () => {
    const { db, store } = open();
    const { id } = store.create({ title: 'D', source: 'blank', text: 'A' });
    store.confirm(id, 1);
    expect(store.saveDraft(id, { text: 'B', expectedDraftRevision: 1 }).dirty).toBe(true);
    expect(store.saveDraft(id, { text: 'A', expectedDraftRevision: 2 }).dirty).toBe(false);
    db.close();
  });
});
