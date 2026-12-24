import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createNodeTransport } from '@mibbeacon/transport/node';
import { createEngine } from './engine';

const source = (module: string, arc: number) => `${module} DEFINITIONS ::= BEGIN
node${arc} OBJECT IDENTIFIER ::= { iso ${arc} }
END`;

describe('MIB workspace activation in the engine', () => {
  it('keeps concurrent imports and announces the new catalog', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'mibbeacon-workspace-'));
    const engine = createEngine(createNodeTransport({ host: 'cli-local', dataDir: directory }), {
      dbPath: ':memory:',
    });
    const events: unknown[] = [];
    engine.events.subscribe('tools', (event) => events.push(event));
    const document = await engine.mibs.workspace.create({
      title: 'Draft',
      source: 'blank',
      text: source('DRAFT-MIB', 99001),
    });
    const preview = await engine.mibs.workspace.preview(document.id);

    await Promise.all([
      engine.mibs.workspace.activate(document.id, 1, preview.activationToken!),
      engine.mibs.importTexts([{ name: 'other.mib', content: source('OTHER-MIB', 99002) }]),
    ]);

    const names = (await engine.mibs.list()).map(({ name }) => name);
    expect(names).toEqual(expect.arrayContaining(['DRAFT-MIB', 'OTHER-MIB']));
    expect(events).toContainEqual(
      expect.objectContaining({
        kind: 'catalog-changed',
        payload: expect.objectContaining({ action: 'activate' }),
      }),
    );
  });
});
