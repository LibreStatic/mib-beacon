import { describe, expect, it } from 'vitest';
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
});
