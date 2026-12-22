import { createSocket } from 'node:dgram';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { SecretStore } from '@mibbeacon/transport';
import { createNodeTransport } from '@mibbeacon/transport/node';
import { createEngine, type EngineOptions } from './engine';
import type { DecodedVarbind, SnmpVarbindInput } from './snmp/types';

const OID = '1.3.6.1.4.1.99999.1.0';
const octets = (value: string | number, rawHex: string): DecodedVarbind => ({
  oid: OID,
  type: 4,
  typeName: 'OctetString',
  value,
  rawValue: rawHex,
  rawHex,
  isError: false,
});

async function engine(options: Partial<EngineOptions>) {
  const directory = await mkdtemp(join(tmpdir(), 'mibbeacon-write-'));
  const values = new Map<string, string>();
  const secrets: SecretStore = {
    set: async (key, value) => void values.set(key, value),
    get: async (key) => values.get(key) ?? null,
    delete: async (key) => void values.delete(key),
    isEncrypted: () => true,
  };
  return createEngine(createNodeTransport({ host: 'cli-local', dataDir: directory, secrets }), {
    dbPath: join(directory, 'mibbeacon.db'),
    ...options,
  });
}

const request = (varbind: Omit<SnmpVarbindInput, 'oid'>) => ({
  agent: { host: '127.0.0.1', version: 'v2c' as const },
  varbind: { oid: OID, ...varbind },
});

describe('Live MIB write verification', () => {
  it('verifies octets, not their text rendering', async () => {
    const answer = octets('43 c3 b3', '43 c3 b3');
    const core = await engine({ agentSetter: async () => [answer], agentTester: async () => [answer] });
    await expect(
      core.liveMibs.writeCell(request({ type: 'OctetString', value: 'C\u00f3' })),
    ).resolves.toMatchObject({ verified: true });
  });

  it('does not accept the ASCII spelling of hex as the requested bytes', async () => {
    const answer = octets('c0', '63 30');
    const core = await engine({ agentSetter: async () => [answer], agentTester: async () => [answer] });
    await expect(
      core.liveMibs.writeCell(request({ type: 'OctetString', value: 'c0', encoding: 'hex' })),
    ).resolves.toMatchObject({ verified: false, mismatch: true });
  });

  it('returns the value the device holds when it differs', async () => {
    const core = await engine({
      agentSetter: async () => [octets('Lon', '4c 6f 6e')],
      agentTester: async () => [octets('Lon', '4c 6f 6e')],
    });
    await expect(
      core.liveMibs.writeCell(request({ type: 'OctetString', value: 'London' })),
    ).resolves.toMatchObject({ mismatch: true, value: { value: 'Lon' } });
  });
});

describe('notification destination for saved agents', () => {
  it('uses port 162 by default and never the profile SNMP port', async () => {
    const core = await engine({});
    const socket = createSocket('udp4');
    await new Promise<void>((resolve) => socket.bind(0, '127.0.0.1', resolve));
    let onProfilePort = 0;
    socket.on('message', () => (onProfilePort += 1));
    const profile = await core.agents.create({
      profile: { name: 'a', host: '127.0.0.1', port: socket.address().port, version: 'v2c' },
      secrets: { community: 'public' },
    } as never);
    const ports: number[] = [];
    core.events.subscribe('packets', (event) => {
      const payload = event.payload as { remotePort?: number; direction?: string };
      if (payload.direction === 'tx') ports.push(payload.remotePort!);
    });
    const agentId = (profile as { id: string }).id;
    await core.traps.send({ agentId, kind: 'trap', trapOid: '1.3.6.1.6.3.1.1.5.1', varbinds: [] });
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect([...new Set(ports)]).toEqual([162]);
    expect(onProfilePort).toBe(0);
    socket.close();
    await core.shutdown?.();
  });
});
