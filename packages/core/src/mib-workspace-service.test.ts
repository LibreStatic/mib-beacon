import { describe, expect, it } from 'vitest';
import { MibStore } from '@mibbeacon/smi';
import { nodeStorageFactory } from '@mibbeacon/transport/node';
import { runMigrations } from './db/migrate';
import { MibWorkspaceStore } from './db/mib-workspace-store';
import { MibWorkspaceService } from './mib-workspace-service';
import { AsyncMutationQueue } from './async-mutex';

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

const vendorSmi = `VENDOR-SMI DEFINITIONS ::= BEGIN
vendorRoot OBJECT IDENTIFIER ::= { iso 99997 }
END`;
const vendorMib = (description: string) => `VENDOR-MIB DEFINITIONS ::= BEGIN
IMPORTS vendorRoot FROM VENDOR-SMI;
vendorValue OBJECT-TYPE
  SYNTAX INTEGER (0..10)
  MAX-ACCESS read-only
  STATUS current
  DESCRIPTION "${description}"
  ::= { vendorRoot 1 }
END`;
const otherMib = `OTHER-MIB DEFINITIONS ::= BEGIN
other OBJECT IDENTIFIER ::= { iso 99996 }
END`;

function harness(activeStore: MibStore, persistCatalog: () => Promise<void> = async () => {}) {
  const db = nodeStorageFactory.open(':memory:');
  runMigrations(db);
  const store = new MibWorkspaceStore(db);
  const queue = new AsyncMutationQueue();
  const service = new MibWorkspaceService(store, {
    activeStore,
    persistCatalog,
    mutateCatalog: (task) => queue.run(task),
  });
  return { db, store, queue, service };
}

describe('MibWorkspaceService against the active catalog', () => {
  it('keeps modules imported while an activation is persisting', async () => {
    const activeStore = new MibStore();
    let release = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    const { db, store, queue, service } = harness(activeStore, () => gate);
    const document = store.create({ title: 'Vendor', source: 'blank', text: valid });
    const preview = service.preview(document.id);
    const activation = service.activate(document.id, 1, preview.activationToken!);
    const imported = queue.run(async () => {
      const candidate = activeStore.fork();
      candidate.importTexts([{ name: 'other.mib', content: otherMib }]);
      activeStore.adopt(candidate);
    });
    // Give an unserialized import the chance to run before the activation ends.
    await new Promise((resolve) => setTimeout(resolve, 10));
    release();
    await Promise.all([activation, imported]);
    expect(activeStore.userModuleNames().sort()).toEqual(['EXAMPLE-MIB', 'OTHER-MIB']);
    db.close();
  });

  it('validates and activates a draft that imports another loaded module', async () => {
    const activeStore = new MibStore();
    activeStore.importTexts([{ name: 'smi.mib', content: vendorSmi }]);
    activeStore.importTexts([{ name: 'vendor.mib', content: vendorMib('Old') }]);
    const { db, service } = harness(activeStore);
    const document = service.clone({
      title: 'Copy',
      moduleName: 'VENDOR-MIB',
      text: vendorMib('New'),
    } as never);

    // Before any activation the draft is compared with the loaded module.
    const preview = service.preview(document.id);
    expect(preview.diagnostics.filter(({ severity }) => severity === 'error')).toEqual([]);
    expect(preview.state).toBe('success');
    expect(preview.replacedModules).toEqual(['VENDOR-MIB']);
    expect(preview.activeChanged).toBe(false);
    expect(preview.diff?.symbols.find(({ key }) => key.endsWith('vendorValue'))?.changes).toEqual([
      { field: 'description', before: 'Old', after: 'New' },
    ]);

    await service.activate(document.id, 1, preview.activationToken!);
    expect(activeStore.getSource('VENDOR-MIB')).toContain('"New"');
    expect(service.preview(document.id).activeChanged).toBe(false);
    db.close();
  });

  it('flags an active module changed elsewhere and refuses a stale confirmation', async () => {
    const activeStore = new MibStore();
    activeStore.importTexts([{ name: 'smi.mib', content: vendorSmi }]);
    activeStore.importTexts([{ name: 'vendor.mib', content: vendorMib('Old') }]);
    const { db, service } = harness(activeStore);
    const document = service.clone({
      title: 'Copy',
      moduleName: 'VENDOR-MIB',
      text: vendorMib('Draft'),
    } as never);
    const preview = service.preview(document.id);
    activeStore.replaceTexts([{ name: 'vendor.mib', content: vendorMib('Newer') }], ['VENDOR-MIB']);

    await expect(service.activate(document.id, 1, preview.activationToken!)).rejects.toThrow(
      /active module changed/,
    );
    expect(activeStore.getSource('VENDOR-MIB')).toContain('"Newer"');
    expect(service.preview(document.id).activeChanged).toBe(true);
    db.close();
  });
});
