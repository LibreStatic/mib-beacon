import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { HttpClient, Transport } from '@mibbeacon/transport';
import { createNodeTransport, nodeStorageFactory } from '@mibbeacon/transport/node';
import type { ResolverOperationStatus } from './api/engine-api';
import { createEngine } from './engine';

type Engine = ReturnType<typeof createEngine>;

const LEAF = `LEAF-MIB DEFINITIONS ::= BEGIN
IMPORTS enterprises FROM SNMPv2-SMI;
leafNode OBJECT IDENTIFIER ::= { enterprises 99001 }
END`;

function transport(fetch: HttpClient['fetch']): Transport {
  return { ...createNodeTransport({ host: 'cli-local', dataDir: tmpdir() }), http: { fetch } };
}

const reply = (status: number, text = '') => ({
  status,
  ok: status < 300,
  headers: {},
  text,
  bytes: text.length,
});

const source = (id: string, priority: number) => ({
  config: {
    id,
    kind: 'http-template' as const,
    name: id,
    enabled: true,
    priority,
    urlTemplate: `https://${id}.example/@mib@`,
    authKind: 'none' as const,
  },
});

async function until(engine: Engine, handleId: string, states: ResolverOperationStatus['state'][]) {
  const deadline = Date.now() + 5_000;
  while (Date.now() < deadline) {
    const status = await engine.resolver.status(handleId);
    if (status && states.includes(status.state)) return status;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error(`operation did not reach ${states.join('/')}`);
}

const finished = ['done', 'partial', 'incomplete', 'error', 'cancelled', 'expired'] as const;

describe('resolver behaviour under failures', () => {
  it('does not cache an OID lookup made while sources were unreachable', async () => {
    let online = false;
    const dbPath = join(await mkdtemp(join(tmpdir(), 'mibbeacon-offline-')), 'engine.db');
    const engine = createEngine(
      transport(async ({ url }) => {
        if (!online) throw new Error('getaddrinfo ENOTFOUND');
        // The IANA registry is a single document that must exist.
        return url.includes('iana') ? reply(200, 'PRIVATE ENTERPRISE NUMBERS') : reply(404);
      }),
      { dbPath },
    );
    await engine.resolver.settings.update({ enabled: true, externalConsentRemembered: true });
    const lookup = async () => {
      const { handleId } = await engine.resolver.lookupOid({
        oid: '1.3.6.1.4.1.424242',
        network: true,
      });
      return (await until(engine, handleId, [...finished])).result as {
        failedSources?: string[];
        fromCache: boolean;
      };
    };

    const offline = await lookup();
    expect(offline.failedSources?.length).toBeGreaterThan(0);
    const db = nodeStorageFactory.open(dbPath);
    expect(
      db.get<{ count: number }>('SELECT COUNT(*) AS count FROM resolver_lookup_cache'),
    ).toEqual({ count: 0 });
    db.close();

    online = true;
    const retried = await lookup();
    expect(retried.fromCache).toBe(false);
    expect(retried.failedSources ?? []).toEqual([]);
    await engine.system.shutdown();
  });

  it('keeps the downloaded modules of an incomplete closure', async () => {
    let requests = 0;
    const engine = createEngine(
      transport(async ({ url }) => {
        requests += 1;
        return /\/LEAF-MIB(\.|$)/i.test(url) ? reply(200, LEAF) : reply(404);
      }),
      { dbPath: ':memory:' },
    );
    await engine.resolver.settings.update({ enabled: true, externalConsentRemembered: true });
    await engine.resolver.sources.create(source('fixture', 0));
    const first = await engine.resolver.resolveModules(['LEAF-MIB', 'MISSING-MIB']);
    await expect(until(engine, first.handleId, [...finished])).resolves.toMatchObject({
      state: 'incomplete',
      loadedModules: [],
    });
    await expect(engine.resolver.cache.stats()).resolves.toMatchObject({ entries: 1 });

    const before = requests;
    const second = await engine.resolver.loadCachedModules(['LEAF-MIB']);
    await expect(until(engine, second.handleId, [...finished])).resolves.toMatchObject({
      state: 'done',
    });
    expect(requests).toBe(before);
    await engine.system.shutdown();
  });

  it('lets other catalog changes run while a consent question is open', async () => {
    const engine = createEngine(
      transport(async () => reply(404)),
      { dbPath: ':memory:' },
    );
    await engine.resolver.settings.update({ enabled: true });
    await engine.resolver.sources.create(source('fixture', 0));
    const waiting = await engine.resolver.resolveModules(['ABSENT-MIB']);
    await until(engine, waiting.handleId, ['awaiting-consent']);

    const local = await engine.mibs.startImport({ files: [{ name: 'leaf.mib', content: LEAF }] });
    await expect(until(engine, local.handleId, [...finished])).resolves.toMatchObject({
      state: 'done',
    });
    await expect(engine.resolver.status(waiting.handleId)).resolves.toMatchObject({
      state: 'awaiting-consent',
    });
    await engine.resolver.cancel(waiting.handleId);
    await engine.system.shutdown();
  });

  it('keeps the source order through export and import', async () => {
    const first = createEngine(
      transport(async () => reply(404)),
      { dbPath: ':memory:' },
    );
    for (const [index, id] of ['alpha', 'bravo', 'charlie'].entries())
      await first.resolver.sources.create(source(id, index));
    await first.resolver.sources.reorder(['charlie', 'alpha', 'bravo']);
    const order = async (engine: Engine) =>
      (await engine.resolver.sources.list())
        .filter((item) => ['alpha', 'bravo', 'charlie'].includes(item.id))
        .sort((left, right) => left.priority - right.priority)
        .map((item) => item.id);
    expect(await order(first)).toEqual(['charlie', 'alpha', 'bravo']);

    const second = createEngine(
      transport(async () => reply(404)),
      { dbPath: ':memory:' },
    );
    await second.resolver.sources.importCustom(await first.resolver.sources.exportCustom());
    expect(await order(second)).toEqual(['charlie', 'alpha', 'bravo']);
    await first.system.shutdown();
    await second.system.shutdown();
  });
});
