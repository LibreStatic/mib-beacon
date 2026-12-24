import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { HttpClient, Transport } from '@mibbeacon/transport';
import { createNodeTransport, nodeStorageFactory } from '@mibbeacon/transport/node';
import { runMigrations } from './db/migrate';
import { createEngine } from './engine';
import {
  HEALTH_HISTORY_LIMIT,
  HEALTH_HISTORY_MAX_AGE_MS,
  ResolverHealthStore,
} from './resolver-health';

type Engine = ReturnType<typeof createEngine>;

const source = {
  config: {
    id: 'probed',
    kind: 'http-template' as const,
    name: 'Probed source',
    enabled: true,
    priority: 0,
    urlTemplate: 'https://mibs.example/@mib@',
    authKind: 'none' as const,
    testModule: 'IF-MIB',
  },
};

function transport(fetch: HttpClient['fetch']): Transport {
  return { ...createNodeTransport({ host: 'cli-local', dataDir: tmpdir() }), http: { fetch } };
}

const status =
  (code: number): HttpClient['fetch'] =>
  async () => ({
    status: code,
    ok: code < 300,
    headers: {},
    text: '',
    bytes: 0,
  });

async function prepare(engine: Engine) {
  await engine.resolver.settings.update({ enabled: true, externalConsentRemembered: true });
  await engine.resolver.sources.create(source);
}

async function settledSummary(engine: Engine) {
  const deadline = Date.now() + 5_000;
  while (Date.now() < deadline) {
    const record = (await engine.resolver.health.summary()).find(
      (item) => item.sourceId === 'probed',
    );
    if (record && !['unknown', 'queued', 'checking'].includes(record.state)) return record;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error('health check did not settle');
}

describe('resolver source health through the engine', () => {
  it.each([
    [401, 'authentication'],
    [429, 'rate-limit'],
  ])('reports HTTP %s with its stage and status', async (code, stage) => {
    const engine = createEngine(transport(status(code)), { dbPath: ':memory:' });
    await prepare(engine);
    await engine.resolver.health.check('probed');
    await expect(settledSummary(engine)).resolves.toMatchObject({ stage });
    const [latest] = await engine.resolver.health.history('probed');
    expect(latest).toMatchObject({ stage, responseMetadata: { httpStatus: code } });
    await engine.system.shutdown();
  });

  it('does not leave a probe checking after the process stopped during it', async () => {
    const dbPath = join(await mkdtemp(join(tmpdir(), 'mibbeacon-health-')), 'engine.db');
    const hung = createEngine(
      transport(() => new Promise<never>(() => undefined)),
      { dbPath },
    );
    await prepare(hung);
    await hung.resolver.health.check('probed');
    await expect
      .poll(async () => (await hung.resolver.health.summary()).map((item) => item.state))
      .toContain('checking');

    // No shutdown: the first engine stands for a process that was killed.
    const restarted = createEngine(transport(status(404)), { dbPath });
    const record = (await restarted.resolver.health.summary()).find(
      (item) => item.sourceId === 'probed',
    );
    expect(record).toMatchObject({ state: 'uncertain', stage: 'unknown-after-disconnect' });
    await restarted.system.shutdown();
  });

  it('keeps a bounded history', () => {
    const db = nodeStorageFactory.open(':memory:');
    runMigrations(db);
    let now = HEALTH_HISTORY_MAX_AGE_MS * 3;
    const store = new ResolverHealthStore(db, () => now);
    const save = (revision: number, checkedAt: number) =>
      store.save({
        runId: `run-${revision}`,
        sourceId: 'probed',
        revision,
        state: 'healthy',
        stage: 'complete',
        checkedAt,
        responseMetadata: {},
      } as Parameters<ResolverHealthStore['save']>[0]);
    for (let index = 0; index < HEALTH_HISTORY_LIMIT + 20; index += 1) save(index + 1, now);
    const count = () =>
      db.get<{ count: number }>('SELECT COUNT(*) AS count FROM resolver_source_health')!.count;
    expect(count()).toBe(HEALTH_HISTORY_LIMIT);
    now += HEALTH_HISTORY_MAX_AGE_MS + 1;
    save(1_000, now);
    expect(count()).toBe(1);
    db.close();
  });
});
