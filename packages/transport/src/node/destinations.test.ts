import http from 'node:http';
import net from 'node:net';
import type { AddressInfo } from 'node:net';
import { gzipSync } from 'node:zlib';
import { afterEach, describe, expect, it } from 'vitest';

import { createDestinationGuard, DestinationRefusedError } from './destinations';
import { createGuardedClients } from './guarded';
import { createNodeTransport } from './index';
import { createInMemorySecretStore } from './secrets';

const closers: (() => void)[] = [];
afterEach(() => closers.splice(0).forEach((close) => close()));

async function listen(handler: http.RequestListener, host = '127.0.0.1') {
  const server = http.createServer(handler);
  await new Promise<void>((resolve) => server.listen(0, host, resolve));
  closers.push(() => server.close());
  return (server.address() as AddressInfo).port;
}

const resolving = (answers: Record<string, string[]>) =>
  createDestinationGuard({
    lookup: async (host) => answers[host] ?? [],
    ownAddresses: () => ['192.168.7.7'],
  });

describe('appliance destinations', () => {
  it.each([
    '127.0.0.1',
    '::1',
    '0.0.0.0',
    '169.254.169.254',
    'fe80::1',
    '::ffff:127.0.0.1',
    '::ffff:a9fe:a9fe',
    '64:ff9b::7f00:1',
    '2002:a9fe:a9fe::',
    '::127.0.0.1',
    'fd00:ec2::254',
    '100.100.100.200',
    '192.168.7.7',
  ])('always refuses %s', async (address) => {
    await expect(resolving({}).resolve(address)).rejects.toThrow(DestinationRefusedError);
    await expect(resolving({ name: ['192.0.2.1', address] }).resolve('name')).rejects.toThrow(
      DestinationRefusedError,
    );
  });

  it('allows private networks by default, and only the listed ones under restriction', async () => {
    const guard = resolving({});
    await expect(guard.resolve('10.1.2.3')).resolves.toEqual(['10.1.2.3']);
    await expect(guard.resolve('[fd12::1]')).resolves.toEqual(['fd12::1']);
    guard.setPolicy({ privateNetworks: 'restrict', allowed: ['10.1.0.0/16', '169.254.0.0/16'] });
    await expect(guard.resolve('10.1.2.3')).resolves.toBeDefined();
    await expect(guard.resolve('10.2.0.1')).rejects.toThrow('does not allow this private network');
    await expect(guard.resolve('93.184.215.14')).resolves.toBeDefined();
    // The list cannot reopen what is always refused.
    await expect(guard.resolve('169.254.169.254')).rejects.toThrow(DestinationRefusedError);
  });

  it('refuses every protocol of an appliance transport on loopback, before connecting', async () => {
    let connections = 0;
    const server = net.createServer((socket) => {
      connections += 1;
      socket.destroy();
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    closers.push(() => server.close());
    const port = (server.address() as AddressInfo).port;
    const secrets = createInMemorySecretStore();
    const transport = createNodeTransport({ host: 'appliance', secrets });
    for (const host of ['127.0.0.1', 'localhost']) {
      await expect(transport.http.fetch({ url: `http://${host}:${port}/` })).rejects.toThrow(
        'not an allowed destination',
      );
      await expect(transport.tcp.create().connect(port, host)).rejects.toThrow(
        'not an allowed destination',
      );
      await expect(transport.ssh!.probeHostKey({ host, port, username: 'u' })).rejects.toThrow(
        'not an allowed destination',
      );
      await expect(
        transport.email!.send({
          host,
          port,
          secure: false,
          username: 'u',
          password: 'p',
          to: ['a@example.test'],
          subject: 's',
          text: 't',
        }),
      ).rejects.toThrow('not an allowed destination');
    }
    expect(connections).toBe(0);
  });

  it('keeps desktop and mobile hosts as they were', async () => {
    const port = await listen((_req, res) => res.end('ok'));
    const transport = createNodeTransport({ host: 'desktop' });
    expect((await transport.http.fetch({ url: `http://127.0.0.1:${port}/` })).text).toBe('ok');
    expect(transport.destinations).toBeUndefined();
  });

  /** Loopback stands for an allowed server here: the classification itself is tested above. */
  function reachable(answers: () => string[]) {
    const real = createDestinationGuard();
    const seen: string[] = [];
    const check = async (host: string) => {
      const addresses = host === 'allowed.test' ? answers() : [host];
      if (addresses.every((address) => address === '127.0.0.1')) return addresses;
      return real.resolve(addresses[0]!);
    };
    const guard = {
      ...real,
      resolve: async (host: string) => {
        seen.push(host);
        return check(host);
      },
      lookupFor: () =>
        ((host, options, callback) => {
          guard.resolve(host).then(
            (list) =>
              options.all
                ? callback(
                    null,
                    list.map((address) => ({ address, family: 4 })),
                  )
                : callback(null, list[0]!, 4),
            (error: Error) => callback(error, ''),
          );
        }) as net.LookupFunction,
    };
    return { seen, clients: createGuardedClients(guard, createInMemorySecretStore()) };
  }

  it('checks every redirect and connects to the checked address', async () => {
    let port = 0;
    port = await listen((req, res) => {
      if (req.url === '/redirect') {
        res.writeHead(302, { location: 'http://169.254.169.254/secret' }).end();
      } else if (req.url === '/gzip') {
        res.writeHead(200, { 'content-encoding': 'gzip' }).end(gzipSync('zipped'));
      } else res.end(`${req.headers.host} ${req.url}`);
    });
    const { seen, clients } = reachable(() => ['127.0.0.1']);
    const base = `http://allowed.test:${port}`;
    // The name does not exist in DNS: only the checked address can have answered.
    expect((await clients.http.fetch({ url: `${base}/page` })).text).toBe(
      `allowed.test:${port} /page`,
    );
    expect((await clients.http.fetch({ url: `${base}/gzip` })).text).toBe('zipped');
    await expect(clients.http.fetch({ url: `${base}/redirect` })).rejects.toThrow(
      'not an allowed destination',
    );
    expect(seen).toContain('169.254.169.254');
  });
});
