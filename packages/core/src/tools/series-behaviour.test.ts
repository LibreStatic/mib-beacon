import { describe, expect, it } from 'vitest';
import type { DecodedVarbind } from '../snmp/types';
import { createEngine } from '../engine';
import { createNodeTransport } from '@mibbeacon/transport/node';

const secrets = () => {
  const values = new Map<string, string>();
  return {
    isEncrypted: () => true,
    set: async (key: string, value: string) => void values.set(key, value),
    get: async (key: string) => values.get(key) ?? null,
    delete: async (key: string) => void values.delete(key),
  };
};

async function harness() {
  const clock = { now: 1_000_000 };
  const counter = { value: 1_000 };
  const engine = createEngine(createNodeTransport({ host: 'cli-local', secrets: secrets() }), {
    dbPath: ':memory:',
    tools: { now: () => clock.now },
    agentTester: async (_agent, oids) =>
      oids.map(
        (oid): DecodedVarbind => ({
          oid,
          type: 65,
          typeName: 'Counter32',
          value: oid === '1.3.6.1.2.1.1.3.0' ? 1 : counter.value,
          rawValue: String(oid === '1.3.6.1.2.1.1.3.0' ? 1 : counter.value),
        }),
      ),
  });
  const agent = await engine.agents.create({
    profile: { name: 'fixture', host: '127.0.0.1', version: 'v2c' },
    secrets: { community: 'fixture' },
  });
  const series = await engine.tools.polls.create({
    name: 'in',
    agentId: agent.id,
    oid: '1.3.6.1.2.1.2.2.1.10.1',
    intervalMs: 60_000,
    mode: 'raw',
  });
  return { engine, clock, counter, series };
}

describe('poll series behaviour', () => {
  it('samples on request before the series is due', async () => {
    const h = await harness();
    for (let index = 0; index < 3; index += 1) {
      h.clock.now += 1_200;
      await h.engine.tools.polls.sampleNow([h.series.id]);
    }
    expect(await h.engine.tools.polls.samples(h.series.id)).toHaveLength(3);
  });

  it('recomputes the stored history when the mode changes', async () => {
    const h = await harness();
    for (const value of [1_000, 3_000, 7_000]) {
      h.counter.value = value;
      h.clock.now += 2_000;
      await h.engine.tools.polls.sampleNow([h.series.id]);
    }
    const values = async () =>
      (await h.engine.tools.polls.samples(h.series.id)).map((sample) => sample.value);
    await h.engine.tools.polls.update(h.series.id, { mode: 'rate-per-sec' });
    expect(await values()).toEqual([null, 1_000, 2_000]);
    await h.engine.tools.polls.update(h.series.id, { mode: 'raw' });
    expect(await values()).toEqual([1_000, 3_000, 7_000]);
  });

  it('rejects a watch threshold that could never alert', async () => {
    const h = await harness();
    for (const threshold of [Number.NaN, null as unknown as number]) {
      await expect(
        h.engine.tools.watches.save({
          seriesId: h.series.id,
          name: 'comma',
          operator: '>',
          threshold,
          thresholdMode: 'value',
        }),
      ).rejects.toThrow(/finite number/);
    }
    expect(await h.engine.tools.watches.list()).toEqual([]);
  });
});
