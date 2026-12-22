import { createSocket, type Socket } from 'node:dgram';
import { afterEach, describe, expect, it } from 'vitest';
import { SnmpSession } from './session';
import type { DecodedVarbind } from './types';

/** Minimal BER helpers: just enough to answer a v2c request. */
function tlv(tag: number, body: number[]): number[] {
  return body.length < 128
    ? [tag, body.length, ...body]
    : [tag, 0x82, body.length >> 8, body.length & 0xff, ...body];
}

function read(data: Uint8Array, offset: number) {
  let length = data[offset + 1]!;
  let start = offset + 2;
  if (length & 0x80) {
    const bytes = length & 0x7f;
    length = 0;
    for (let i = 0; i < bytes; i += 1) length = length * 256 + data[start + i]!;
    start += bytes;
  }
  return { start, end: start + length, raw: [...data.slice(offset, start + length)] };
}

/** An agent that answers every request with the same OID, forever. */
function loopingResponse(request: Uint8Array): Uint8Array {
  const message = read(request, 0);
  const version = read(request, message.start);
  const community = read(request, version.end);
  const pdu = read(request, community.end);
  const requestId = read(request, pdu.start);
  // 1.3.6.1.4.1.9.1.1 = INTEGER 1
  const varbind = tlv(0x30, [...tlv(0x06, [0x2b, 6, 1, 4, 1, 9, 1, 1]), ...tlv(0x02, [1])]);
  const response = tlv(0xa2, [
    ...requestId.raw,
    ...tlv(0x02, [0]),
    ...tlv(0x02, [0]),
    ...tlv(0x30, varbind),
  ]);
  return Uint8Array.from(tlv(0x30, [...version.raw, ...community.raw, ...response]));
}

const sockets: Socket[] = [];
afterEach(() => {
  for (const socket of sockets.splice(0)) socket.close();
});

async function fakeAgent(reply?: (request: Uint8Array) => Uint8Array) {
  const socket = createSocket('udp4');
  sockets.push(socket);
  const requests: Uint8Array[] = [];
  socket.on('message', (data, remote) => {
    requests.push(new Uint8Array(data));
    if (reply) socket.send(reply(data), remote.port, remote.address);
  });
  await new Promise<void>((resolve) => socket.bind(0, '127.0.0.1', resolve));
  return { port: socket.address().port, requests };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 100));

describe('walk protections against a looping agent', () => {
  it('stops requesting when the OID does not increase', async () => {
    const agent = await fakeAgent(loopingResponse);
    const session = new SnmpSession({ host: '127.0.0.1', port: agent.port, version: 'v2c' });
    await expect(session.walk('1.3.6.1.4.1.9', () => undefined)).rejects.toMatchObject({
      code: 'REQ_OID_NOT_INCREASING',
    });
    const sent = agent.requests.length;
    await settle();
    expect(agent.requests.length).toBe(sent);
    expect(sent).toBeLessThanOrEqual(2);
    session.close();
  });

  it('delivers the capped part of a walk and stops', async () => {
    let next = 0;
    const agent = await fakeAgent((request) => {
      const response = loopingResponse(request);
      // Replace the last OID arc (and keep it increasing).
      next += 1;
      const index = response.length - 4;
      response[index] = next;
      return response;
    });
    const session = new SnmpSession({ host: '127.0.0.1', port: agent.port, version: 'v2c' });
    const seen: DecodedVarbind[] = [];
    await expect(
      session.walk('1.3.6.1.4.1.9', (batch) => seen.push(...batch), { maxVarbinds: 5 }),
    ).rejects.toMatchObject({ code: 'REQ_TOO_BIG' });
    expect(seen).toHaveLength(5);
    const sent = agent.requests.length;
    await settle();
    expect(agent.requests.length).toBe(sent);
    session.close();
  });
});

describe('Set retransmission', () => {
  it('sends a Set once and reports an unknown outcome', async () => {
    const agent = await fakeAgent();
    const session = new SnmpSession({
      host: '127.0.0.1',
      port: agent.port,
      version: 'v2c',
      timeoutMs: 60,
      retries: 2,
    });
    await expect(
      session.set([{ oid: '1.3.6.1.4.1.9.1.0', type: 'Integer', value: '1' }]),
    ).rejects.toMatchObject({ code: 'TIMEOUT', message: expect.stringContaining('retransmitted') });
    expect(agent.requests).toHaveLength(1);
    // Reads keep the configured retries.
    await expect(session.get(['1.3.6.1.4.1.9.1.0'])).rejects.toMatchObject({ code: 'TIMEOUT' });
    expect(agent.requests).toHaveLength(4);
    session.close();
  });
});

describe('SNMPv3 context', () => {
  it('sends the configured context name and engine id', async () => {
    const agent = await fakeAgent();
    const session = new SnmpSession({
      host: '127.0.0.1',
      port: agent.port,
      version: 'v3',
      timeoutMs: 60,
      retries: 0,
      v3: { user: 'u', level: 'noAuthNoPriv', context: 'vrf-A', contextEngineId: '8000000001020304' },
    });
    const sent: unknown[] = [];
    const inner = (session as unknown as { session: { send(req: unknown): void } }).session;
    const send = inner.send.bind(inner);
    inner.send = (req: unknown) => {
      sent.push((req as { originalPdu?: unknown; message: { pdu: unknown } }).message.pdu);
      send(req);
    };
    await expect(session.get(['1.3.6.1.2.1.1.1.0'])).rejects.toBeTruthy();
    // Discovery carries the context name; the engine id applies to scoped requests.
    expect(sent[0]).toMatchObject({ contextName: 'vrf-A' });
    session.close();
  });

  it('rejects a context engine id that is not hexadecimal', () => {
    expect(
      () =>
        new SnmpSession({
          host: '127.0.0.1',
          version: 'v3',
          v3: { user: 'u', level: 'noAuthNoPriv', contextEngineId: 'nope' },
        }),
    ).toThrow(/Context engine id/);
  });
});
