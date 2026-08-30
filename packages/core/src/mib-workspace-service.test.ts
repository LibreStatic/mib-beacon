import { describe, expect, it } from 'vitest';
import { MibStore } from '@mibbeacon/smi';
import { nodeStorageFactory } from '@mibbeacon/transport/node';
import { runMigrations } from './db/migrate';
import { MibWorkspaceStore } from './db/mib-workspace-store';
import { MibWorkspaceService } from './mib-workspace-service';

const valid = `EXAMPLE-MIB DEFINITIONS ::= BEGIN
root OBJECT IDENTIFIER ::= { iso 99998 }
value OBJECT-TYPE
  SYNTAX INTEGER (0..10)
  MAX-ACCESS read-only
  STATUS current
  DESCRIPTION "Initial"
  ::= { root 1 }
END`;

describe('MibWorkspaceService', () => {
  it('previews a draft in isolation and returns a structural diff', () => {
    const db = nodeStorageFactory.open(':memory:');
    runMigrations(db);
    const store = new MibWorkspaceStore(
      db,
      () => 1_700_000_000_000,
      (prefix) => `${prefix}-1`,
    );
    const service = new MibWorkspaceService(store);
    const document = store.create({ title: 'Example', source: 'catalog-clone', text: valid });

    const first = service.preview(document.id, valid);
    expect(first.state).toBe('success');
    expect(first.preview.symbols.some(({ name }) => name === 'value')).toBe(true);

    const saved = service.saveDraft(document.id, {
      text: valid.replace('Initial', 'Updated').replace('0..10', '0..20'),
      expectedDraftRevision: 1,
    });
    const second = service.preview(document.id, valid);
    expect(second.revision.revision).toBe(saved.draftRevision);
    expect(second.diff?.symbols.find(({ key }) => key.endsWith('::value'))?.kind).toBe('changed');
    expect(
      second.diff?.symbols
        .find(({ key }) => key.endsWith('::value'))
        ?.changes.map(({ field }) => field),
    ).toEqual(['syntax', 'description', 'range']);
    expect(store.getConfirmed(document.id)).toBeNull();
    db.close();
  });

  it('keeps the last successful preview when an invalid draft is saved', () => {
    const db = nodeStorageFactory.open(':memory:');
    runMigrations(db);
    const store = new MibWorkspaceStore(
      db,
      () => 1_700_000_000_000,
      (prefix) => `${prefix}-1`,
    );
    const service = new MibWorkspaceService(store);
    const document = store.create({ title: 'Example', source: 'blank', text: valid });
    expect(service.preview(document.id).preview.valid).toBe(true);
    service.saveDraft(document.id, {
      text: 'EXAMPLE-MIB DEFINITIONS ::= BEGIN\nnot complete',
      expectedDraftRevision: 1,
    });
    const failed = service.preview(document.id);
    expect(failed.state).toBe('error');
    expect(failed.diagnostics.some(({ severity }) => severity === 'error')).toBe(true);
    expect(failed.lastSuccessfulPreview?.symbols.some(({ name }) => name === 'value')).toBe(true);
    expect(store.getConfirmed(document.id)).toBeNull();
    db.close();
  });

  it('activates only the previewed revision and persists before adopting it', async () => {
    const db = nodeStorageFactory.open(':memory:');
    runMigrations(db);
    const store = new MibWorkspaceStore(
      db,
      () => 1_700_000_000_000,
      (prefix) => `${prefix}-1`,
    );
    const activeStore = new MibStore();
    const persisted: MibStore[] = [];
    const service = new MibWorkspaceService(store, {
      activeStore,
      makeToken: () => 'confirm-token',
      persistCatalog: async (candidate) => {
        expect(activeStore.getSource('EXAMPLE-MIB')).toBeUndefined();
        persisted.push(candidate);
      },
    });
    const document = store.create({ title: 'Example', source: 'blank', text: valid });

    const preview = service.preview(document.id);
    expect(preview.activationToken).toBe('confirm-token');
    const activated = await service.activate(
      document.id,
      preview.revision.revision,
      preview.activationToken!,
    );

    expect(persisted).toHaveLength(1);
    expect(activeStore.getSource('EXAMPLE-MIB')).toBe(valid);
    expect(activated).toMatchObject({
      id: document.id,
      confirmedRevision: preview.revision.revision,
      draftRevision: preview.revision.revision,
      dirty: false,
      baseModuleHash: expect.any(String),
    });
    expect(store.getConfirmed(document.id)?.text).toBe(valid);
    await expect(
      service.activate(document.id, preview.revision.revision, 'confirm-token'),
    ).rejects.toThrow(/successful preview|confirmation/i);
    db.close();
  });

  it('exports exact draft text with UTF-8 size and a safe fallback filename', () => {
    const db = nodeStorageFactory.open(':memory:');
    runMigrations(db);
    const store = new MibWorkspaceStore(
      db,
      () => 1_700_000_000_000,
      (prefix) => `${prefix}-1`,
    );
    const service = new MibWorkspaceService(store);
    const text = 'café 日本語';
    const document = store.create({ title: '///', source: 'upload', text });

    expect(service.export(document.id)).toEqual({
      fileName: 'mib-workspace.mib',
      revision: 1,
      text,
      byteLength: new TextEncoder().encode(text).byteLength,
    });
    db.close();
  });
});
