import { createSocket, type Socket } from 'node:dgram';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createNodeTransport } from '@mibbeacon/transport/node';
import type { SecretStore } from '@mibbeacon/transport';
import { createEngine } from './engine';

/** Reads one BER element: its tag, content and the offset after it. */
function element(packet: Buffer, at: number) {
  const tag = packet[at]!;
  let length = packet[at + 1]!;
  let start = at + 2;
  if (length & 0x80) {
    const size = length & 0x7f;
    length = packet.readUIntBE(start, size);
    start += size;
  }
  return { tag, content: packet.subarray(start, start + length), end: start + length };
}

/** max-repetitions of an SNMPv2c GetBulkRequest. */
function maxRepetitions(packet: Buffer): number {
  const message = element(packet, 0).content;
  const community = element(message, element(message, 0).end);
  const pdu = element(message, community.end);
  expect(pdu.tag).toBe(0xa5);
  const nonRepeaters = element(pdu.content, element(pdu.content, 0).end);
  const repetitions = element(pdu.content, nonRepeaters.end).content;
  return repetitions.readUIntBE(0, repetitions.length);
}

const secrets = (): SecretStore => {
  const values = new Map<string, string>();
  return {
    isEncrypted: () => true,
    get: async (key) => values.get(key) ?? null,
    set: async (key, value) => void values.set(key, value),
    delete: async (key) => void values.delete(key),
  } as SecretStore;
};

describe('profile GetBulk default', () => {
  let agent: Socket | undefined;
  afterEach(() => agent?.close());

  it.each(['walk', 'table-fetch'] as const)(
    'sizes the GetBulk of %s from the saved profile',
    async (kind) => {
      agent = createSocket('udp4');
      const received = new Promise<Buffer>((resolve) => agent!.once('message', resolve));
      await new Promise<void>((resolve) => agent!.bind(0, '127.0.0.1', resolve));
      const directory = await mkdtemp(join(tmpdir(), 'mibbeacon-bulk-'));
      const engine = createEngine(
        createNodeTransport({ host: 'cli-local', dataDir: directory, secrets: secrets() }),
        { dbPath: ':memory:' },
      );
      const saved = await engine.agents.create({
        profile: {
          name: 'Bulk target',
          host: '127.0.0.1',
          port: agent.address().port,
          version: 'v2c',
          retries: 0,
          getBulkMaxRepetitions: 37,
        },
        secrets: { community: 'public' },
      });
      const { handleId } = await engine.ops.start({
        agentId: saved.id,
        kind,
        baseOid: '1.3.6.1.2.1.2.2',
      });
      expect(maxRepetitions(await received)).toBe(37);
      await engine.ops.cancel(handleId);
      await engine.system.shutdown();
    },
  );
});
