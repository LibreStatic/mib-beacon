import { describe, expect, it, vi } from 'vitest';
import { createNodeTransport } from '@mibbeacon/transport/node';
import type { SecretStore } from '@mibbeacon/transport';
import { createEngine } from '../engine';
import type { DecodedVarbind } from '../snmp/types';
import { alignTableIndexes, diffWalks, parseNumericSnmpwalkDetailed } from './diff';
import { derivePollValue } from './math';

function secrets(): SecretStore {
  const values = new Map<string, string>();
  return {
    set: async (key, value) => void values.set(key, value),
    get: async (key) => values.get(key) ?? null,
    delete: async (key) => void values.delete(key),
    isEncrypted: () => true,
  };
}

const UPTIME = '1.3.6.1.2.1.1.3.0';

type Reading = string | number | { error: string };

/** Engine whose Get answers come from a mutable table; `rejectWhole` mimics SNMPv1. */
async function harness(rejectWhole = false) {
  const readings = new Map<string, Reading>();
  const types = new Map<string, string>();
  const clock = { now: 1_000_000 };
  const engine = createEngine(createNodeTransport({ host: 'cli-local', secrets: secrets() }), {
    dbPath: ':memory:',
    tools: { now: () => clock.now },
    agentTester: async (_agent, oids) =>
      oids.map((oid): DecodedVarbind => {
        const reading = readings.get(oid) ?? { error: `No value for ${oid}` };
        const failed = typeof reading === 'object';
        if (failed && rejectWhole) throw new Error(`RequestFailedError: NoSuchName ${oid}`);
        return {
          oid,
          type: 2,
          typeName: types.get(oid) ?? 'Counter',
          value: failed ? '' : reading,
          rawValue: failed ? '' : reading,
          isError: failed,
          ...(failed ? { errorText: reading.error } : {}),
        };
      }),
  });
  const agent = await engine.agents.create({
    profile: { name: 'fixture', host: '127.0.0.1', version: 'v2c' },
    secrets: { community: 'fixture' },
  });
  const series = (oid: string, mode: 'raw' | 'delta' | 'rate-per-sec', name = oid) =>
    engine.tools.polls.create({ name, agentId: agent.id, oid, intervalMs: 1_000, mode });
  const tick = async (ms = 1_000) => {
    clock.now += ms;
    await engine.tools.polls.sampleNow();
  };
  const values = async (id: string) =>
    (await engine.tools.polls.samples(id)).map((sample) => sample.value);
  return { engine, agent, readings, types, clock, series, tick, values };
}

describe('counter arithmetic', () => {
  const previous = { raw: '50', at: 0 };

  it('follows the SNMP type rather than the declared width', () => {
    expect(derivePollValue('delta', '40', previous, 1_000, 64, 'Gauge')).toBe(-10);
    expect(derivePollValue('delta', '10', { raw: 4294967290, at: 0 }, 1, 64, 'Counter')).toBe(16);
    expect(derivePollValue('delta', '40', previous, 1_000, 64, 'Counter')).toBeNull();
    expect(derivePollValue('delta', '40', previous, 1_000, 64, 'Counter64')).toBeNull();
  });

  it('drops the sample after a restart instead of reporting a wrap', async () => {
    const h = await harness();
    const oid = '1.3.6.1.2.1.2.2.1.10.1';
    h.types.set(UPTIME, 'TimeTicks');
    const item = await h.series(oid, 'rate-per-sec');
    // Above half of the 32-bit range, so only sysUpTime can tell it was a restart.
    const readings = [
      [3_000_000_000, 500],
      [3_000_001_000, 600],
      [1_000, 5],
      [2_000, 105],
    ] as const;
    for (const [value, uptime] of readings) {
      h.readings.set(oid, value);
      h.readings.set(UPTIME, uptime);
      await h.tick();
    }
    expect(await h.values(item.id)).toEqual([null, 1_000, null, 1_000]);
  });
});

describe('poll scheduling', () => {
  it.each([false, true])('isolates a failing OID (whole request rejected: %s)', async (whole) => {
    const h = await harness(whole);
    h.readings.set('1.3.6.1.2.1.1.1.0', 1);
    h.readings.set('1.3.6.1.2.1.1.7.0', 2);
    const first = await h.series('1.3.6.1.2.1.1.1.0', 'raw', 'a');
    const bad = await h.series('1.3.6.1.2.1.99.0', 'raw', 'b');
    const last = await h.series('1.3.6.1.2.1.1.7.0', 'raw', 'c');
    await h.tick(0);
    const listed = await h.engine.tools.polls.list();
    expect(listed.find((s) => s.id === bad.id)).toMatchObject({ errorCount: 1 });
    for (const good of [first, last]) {
      expect(listed.find((s) => s.id === good.id)).toMatchObject({ errorCount: 0 });
      expect(await h.values(good.id)).toHaveLength(1);
    }
  });

  it('samples on a tick that arrives slightly before the due time', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    try {
      const h = await harness();
      h.readings.set('1.3.6.1.2.1.1.1.0', 1);
      const item = await h.series('1.3.6.1.2.1.1.1.0', 'raw');
      // The scheduler fires every interval; the engine clock says when that really was.
      const scheduled = async (ms: number) => {
        h.clock.now += ms;
        await vi.advanceTimersByTimeAsync(1_000);
        await new Promise((resolve) => setTimeout(resolve, 20));
      };
      await scheduled(0);
      await scheduled(990);
      expect(await h.values(item.id)).toHaveLength(2);
      await scheduled(100);
      expect(await h.values(item.id)).toHaveLength(2);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('watches', () => {
  it('keeps state on missing samples and allows several watches per series', async () => {
    const h = await harness();
    const oid = '1.3.6.1.2.1.1.7.0';
    h.types.set(oid, 'Gauge');
    const item = await h.series(oid, 'raw');
    const save = (name: string, operator: '>' | '<', threshold: number) =>
      h.engine.tools.watches.save({
        seriesId: item.id,
        name,
        operator,
        threshold,
        thresholdMode: 'value',
      });
    await save('high', '>', 10);
    await save('low', '<', 1);
    const breaching = async () =>
      (await h.engine.tools.watches.list()).map((watch) => [watch.name, watch.breaching]);
    h.readings.set(oid, 50);
    await h.tick();
    h.readings.set(oid, 'noSuchInstance');
    await h.tick();
    expect(await breaching()).toEqual([
      ['high', true],
      ['low', false],
    ]);
    h.readings.set(oid, 0);
    await h.tick();
    expect(await breaching()).toEqual([
      ['high', false],
      ['low', true],
    ]);
  });
});

describe('port view rates', () => {
  it('ignores a raw series on the same OID and creates the rate series', async () => {
    const h = await harness();
    const oid = '1.3.6.1.2.1.31.1.1.1.6.1';
    const raw = await h.series(oid, 'raw');
    const created = await h.engine.tools.ports.monitor(h.agent.id, '1', true);
    expect(created.find((series) => series.oid === oid)).toMatchObject({ mode: 'rate-per-sec' });
    expect(created.map((series) => series.id)).not.toContain(raw.id);
    const again = await h.engine.tools.ports.monitor(h.agent.id, '1', true);
    expect(again.map((series) => series.id)).toEqual(created.map((series) => series.id));
  });
});

describe('trace export and discovery progress', () => {
  it('counts trace hits between consecutive samples in the CSV', async () => {
    const h = await harness();
    h.readings.set('1.3.6.1.2.1.1.7.0', 1);
    const item = await h.series('1.3.6.1.2.1.1.7.0', 'raw');
    const start = h.clock.now;
    await h.engine.tools.patterns.annotate({
      name: 'window',
      seriesIds: [item.id],
      cadenceMs: 500,
      startAt: start + 100,
      endAt: start + 2_100,
      color: '#ef4444',
    });
    for (let i = 0; i < 3; i += 1) await h.tick(i === 0 ? 0 : 1_100);
    const csv = await h.engine.tools.polls.exportCsv(item.id);
    const counts = csv
      .split('\n\n')[0]!
      .trim()
      .split('\n')
      .slice(1)
      .map((line) => Number(line.split(',').at(-1)));
    expect(counts).toEqual([0, 3, 1]);
  });

  it('reports monotonically increasing discovery progress up to the total', async () => {
    const engine = createEngine(createNodeTransport({ host: 'cli-local', secrets: secrets() }), {
      dbPath: ':memory:',
      agentTester: async (agent) => {
        // The first host answers last.
        await new Promise((resolve) => setTimeout(resolve, agent.host.endsWith('.1') ? 50 : 1));
        throw new Error('timeout');
      },
    });
    const agent = await engine.agents.create({
      profile: { name: 'fixture', host: '127.0.0.1', version: 'v2c' },
      secrets: { community: 'fixture' },
    });
    const progress: number[] = [];
    const done = new Promise<void>((resolve) => {
      engine.events.subscribe('tools', (event) => {
        if (event.kind === 'discovery-progress')
          progress.push((event.payload as { completed: number }).completed);
        if (event.kind === 'done') resolve();
      });
    });
    await engine.tools.discovery.start({
      target: '192.0.2.0/29',
      credentials: [{ agentId: agent.id, label: 'fixture' }],
      concurrency: 3,
    });
    await done;
    expect(progress).toEqual([1, 2, 3, 4, 5, 6]);
  });
});

describe('walk comparison', () => {
  it('keeps multiline, hex and empty values and counts unknown lines', () => {
    const walk = (second: string, hex: string) =>
      parseNumericSnmpwalkDetailed(
        [
          'garbage',
          '.1.3.6.1.2.1.1.1.0 = STRING: line one',
          `${second} of sysDescr`,
          '.1.3.6.1.2.1.1.4.0 = ""',
          '.1.3.6.1.2.1.2.2.1.6.1 = Hex-STRING: 00 11 22 ',
          hex,
          '',
        ].join('\n'),
      );
    const a = walk('A', 'AA BB CC ');
    expect(a.unrecognized).toBe(1);
    expect(a.rows).toHaveLength(3);
    expect(diffWalks(a.rows, walk('B', 'DD EE FF ').rows).map((row) => row.status)).toEqual([
      'different',
      'equal',
      'different',
    ]);
  });

  it('aligns reassigned table indexes by a key column', () => {
    const table = (indexes: [string, string]) =>
      ['eth0', 'eth1'].flatMap((name, i) => [
        { oid: `1.3.6.1.2.1.2.2.1.2.${indexes[i]}`, value: name },
        { oid: `1.3.6.1.2.1.2.2.1.8.${indexes[i]}`, value: '1' },
      ]);
    const rows = diffWalks(
      table(['1', '2']),
      alignTableIndexes(table(['1', '2']), table(['2', '7']), '1.3.6.1.2.1.2.2.1.2'),
    );
    expect(rows.every((row) => row.status === 'equal')).toBe(true);
  });
});
