import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parseToSnapshot } from '@mibbeacon/smi';
import type { NodeParserClient } from '@mibbeacon/smi/node';
import { createNodeTransport } from '@mibbeacon/transport/node';
import { createEngine } from './engine';

const module = (name: string, arc: number) => {
  const prefix = name.toLowerCase().replace(/-/g, '');
  return `${name} DEFINITIONS ::= BEGIN
IMPORTS enterprises, OBJECT-TYPE, Integer32 FROM SNMPv2-SMI;
${prefix}Root OBJECT IDENTIFIER ::= { enterprises ${arc} }
END
`;
};

/** Runs the real worker-side parse, with the structured clone a thread would do. */
const parserClient = {
  parseFiles: (files: never, options: { context?: never; replaceModules?: string[] } = {}) => ({
    id: 'job',
    cancel: () => undefined,
    promise: parseToSnapshot(files, {
      context: structuredClone(options.context),
      replaceModules: options.replaceModules,
    }).then((snapshot) => ({ protocolVersion: 1, snapshot: structuredClone(snapshot) })),
  }),
  close: async () => undefined,
} as unknown as NodeParserClient;

const directories: string[] = [];
afterEach(async () => {
  await Promise.all(directories.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

async function open(directory?: string, client: NodeParserClient | undefined = parserClient) {
  const dataDir = directory ?? (await mkdtemp(join(tmpdir(), 'mib-import-')));
  if (!directory) directories.push(dataDir);
  const engine = createEngine(createNodeTransport({ host: 'cli-local', dataDir }), {
    dbPath: join(dataDir, 'catalog.db'),
    resolver: { parserClient: client },
  });
  return { engine, dataDir };
}

type Engine = Awaited<ReturnType<typeof open>>['engine'];

async function startImport(engine: Engine, name: string, content: string) {
  const { handleId } = await engine.mibs.startImport({ files: [{ name, content }] });
  for (let attempt = 0; attempt < 1_000; attempt += 1) {
    const status = await engine.resolver.status(handleId);
    if (status && ['done', 'partial', 'error'].includes(status.state)) return status;
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  throw new Error('import did not finish');
}

const users = async (engine: Engine) =>
  (await engine.mibs.list()).filter((item) => !item.isBase).map((item) => item.name);

describe('persistent MIB catalog import', () => {
  it('never bricks or erases the catalog when a loaded module is imported again', async () => {
    const { engine, dataDir } = await open();
    await startImport(engine, 'one', module('AAA-MIB', 1) + module('BBB-MIB', 2));
    const again = await startImport(engine, 'two', module('BBB-MIB', 2) + module('CCC-MIB', 3));
    expect(again.state).toBe('error');
    expect(again.failures[0]?.message).toContain('BBB-MIB');
    expect((await startImport(engine, 'three', module('DDD-MIB', 4))).state).toBe('done');

    const restarted = (await open(dataDir)).engine;
    expect(await users(restarted)).toEqual(['AAA-MIB', 'BBB-MIB', 'DDD-MIB']);
  });

  it('keeps unrestorable rows in the database and logs why', async () => {
    const { engine, dataDir } = await open();
    await startImport(engine, 'one', module('AAA-MIB', 1));
    const transport = createNodeTransport({ host: 'cli-local', dataDir });
    const db = transport.storage.open(join(dataDir, 'catalog.db'));
    db.run("INSERT INTO mib_modules (name, content, loaded_at) VALUES ('BAD-MIB', 'junk', 1)");

    const restarted = (await open(dataDir)).engine;
    const logs = await restarted.logs.query({ limit: 100 });
    expect(logs.some((entry) => entry.message.includes('MIB reload failed for BAD-MIB'))).toBe(true);
    await startImport(restarted, 'two', module('BBB-MIB', 2));
    expect(db.all<{ name: string }>('SELECT name FROM mib_modules ORDER BY name')).toEqual([
      { name: 'AAA-MIB' },
      { name: 'BAD-MIB' },
      { name: 'BBB-MIB' },
    ]);
  });

  it('parses user-dependent files through the worker and persists the original text', async () => {
    const { engine } = await open();
    await startImport(engine, 'one', module('AAA-MIB', 1));
    const source = `Y-MIB DEFINITIONS ::= BEGIN
IMPORTS OBJECT-TYPE, Integer32 FROM SNMPv2-SMI aaamibRoot FROM AAA-MIB;
foo_bar OBJECT-TYPE
  SYNTAX Integer32
  MAX-ACCESS read-only
  STATUS current
  DESCRIPTION "d"
  ::= { aaamibRoot 9 }
`;
    expect((await startImport(engine, 'y', source)).state).toBe('done');
    expect(await engine.mibs.source('Y-MIB')).toBe(source);
    expect((await engine.mibs.node('foo-bar'))?.oid).toBe('1.3.6.1.4.1.1.9');
    expect((await engine.mibs.module('Y-MIB'))?.diagnostics?.length).toBeGreaterThan(0);
    await expect(engine.mibs.unload('AAA-MIB')).rejects.toThrow('Y-MIB');
    expect(await engine.mibs.dependents('AAA-MIB')).toEqual(['Y-MIB']);
  });

  it('commits the good files of a batch without a worker', async () => {
    const { engine } = await open(undefined, {
      parseFiles: () => ({
        id: 'job',
        cancel: () => undefined,
        promise: Promise.reject(
          Object.assign(new Error('no worker'), { code: 'PARSER_WORKER_UNAVAILABLE' }),
        ),
      }),
      close: async () => undefined,
    } as unknown as NodeParserClient);
    const { handleId } = await engine.mibs.startImport({
      files: [
        { name: 'good', content: module('AAA-MIB', 1) },
        { name: 'bad', content: 'no module here' },
      ],
    });
    await expect
      .poll(async () => (await engine.resolver.status(handleId))?.state)
      .toBe('partial');
    expect(await users(engine)).toEqual(['AAA-MIB']);
  });
});
