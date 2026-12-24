import { createServer, type AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';
import { nodeTcpFactory } from './tcp';

describe('node TCP TLS upgrade', () => {
  it('can negotiate TLS with a server addressed by IP', async () => {
    const server = createServer((socket) => {
      socket.on('error', () => undefined);
      socket.once('data', () => socket.end('not a TLS server'));
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const client = nodeTcpFactory.create();
    try {
      await client.connect((server.address() as AddressInfo).port, '127.0.0.1');
      // The handshake must start and fail on the peer's reply, not be refused locally.
      await expect(client.startTls({ serverName: '127.0.0.1' })).rejects.not.toThrow(/ServerName/);
    } finally {
      await client.end();
      server.close();
    }
  });
});
