import { afterEach, describe, expect, it } from 'vitest';
import { createSocket } from 'node:dgram';
import { TrapReceiver, type TrapRecord } from './receiver';
import { SnmpSession } from './session';

async function freePort(): Promise<number> {
  const socket = createSocket('udp4');
  await new Promise<void>((resolve) => socket.bind(0, resolve));
  const { port } = socket.address();
  await new Promise<void>((resolve) => socket.close(() => resolve()));
  return port;
}

const receivers: TrapReceiver[] = [];
afterEach(async () => {
  await Promise.all(receivers.splice(0).map((receiver) => receiver.stop()));
});

async function inform(port: number, user: string, host = '127.0.0.1') {
  const session = new SnmpSession({
    host,
    port,
    version: 'v3',
    transport: host.includes(':') ? 'udp6' : 'udp4',
    timeoutMs: 1_000,
    retries: 0,
    v3: { user, level: 'noAuthNoPriv' },
  });
  try {
    await session.sendNotification({ kind: 'inform', trapOid: '1.3.6.1.6.3.1.1.5.1', varbinds: [] });
    return true;
  } catch {
    return false;
  } finally {
    session.close();
  }
}

describe('running trap receiver', () => {
  it('applies added and revoked v3 users without a restart', async () => {
    const traps: TrapRecord[] = [];
    const receiver = new TrapReceiver((trap) => traps.push(trap));
    receivers.push(receiver);
    const port = await freePort();
    await receiver.start({ port, transport: 'udp4', v3Users: [{ name: 'u1', level: 1 }] });
    await expect(inform(port, 'u1')).resolves.toBe(true);
    await expect(inform(port, 'u2')).resolves.toBe(false);
    receiver.setV3Users([{ name: 'u2', level: 1 }]);
    await expect(inform(port, 'u2')).resolves.toBe(true);
    await expect(inform(port, 'u1')).resolves.toBe(false);
  });

  it('listens on IPv4 and IPv6 in dual mode without counting a drop', async () => {
    const receiver = new TrapReceiver(() => undefined);
    receivers.push(receiver);
    const port = await freePort();
    const bound = await receiver.start({ port, v3Users: [{ name: 'u1', level: 1 }] });
    expect(bound.transports).toEqual(['udp4', 'udp6']);
    await expect(inform(port, 'u1', '::1')).resolves.toBe(true);
    await expect(inform(port, 'u1')).resolves.toBe(true);
    expect(receiver.dropCount).toBe(0);
  });
});
