import { createServer, type IncomingHttpHeaders, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { isPrivateAddress, nodeHttpClient } from './http';

const cleanup: (() => void)[] = [];
afterEach(() => cleanup.splice(0).forEach((close) => close()));

async function server(respond: (path: string, response: ServerResponse) => void) {
  const seen: { path: string; headers: IncomingHttpHeaders }[] = [];
  const instance = createServer((request, response) => {
    seen.push({ path: request.url ?? '', headers: request.headers });
    respond(request.url ?? '', response);
  });
  await new Promise<void>((resolve) => instance.listen(0, '127.0.0.1', resolve));
  cleanup.push(() => {
    instance.closeAllConnections();
    instance.close();
  });
  return { url: `http://127.0.0.1:${(instance.address() as AddressInfo).port}`, seen };
}

const ok = (_path: string, response: ServerResponse) => void response.end('content');
const redirectTo = (location: string) => (_path: string, response: ServerResponse) => {
  response.writeHead(302, { location });
  response.end();
};
const secrets = { Authorization: 'Bearer top-secret', 'X-Api-Key': 'also-secret' };

describe('node HTTP client redirects', () => {
  it('drops caller headers when a redirect leaves the origin', async () => {
    const other = await server(ok);
    const origin = await server(redirectTo(`${other.url}/file`));
    await expect(
      nodeHttpClient.fetch({ url: `${origin.url}/start`, headers: secrets }),
    ).resolves.toMatchObject({ status: 200, text: 'content' });
    expect(origin.seen[0]!.headers['x-api-key']).toBe('also-secret');
    expect(other.seen).toHaveLength(1);
    expect(other.seen[0]!.headers.authorization).toBeUndefined();
    expect(other.seen[0]!.headers['x-api-key']).toBeUndefined();
    expect(JSON.stringify(other.seen)).not.toContain('secret');
  });

  it('keeps headers on a same-origin redirect', async () => {
    const origin = await server((path, response) => {
      if (path === '/start') redirectTo('/file')(path, response);
      else ok(path, response);
    });
    await nodeHttpClient.fetch({ url: `${origin.url}/start`, headers: secrets });
    expect(origin.seen[1]!.headers['x-api-key']).toBe('also-secret');
  });

  it('checks every redirect target before contacting it', async () => {
    const other = await server(ok);
    const origin = await server(redirectTo(`${other.url}/file`));
    await expect(
      nodeHttpClient.fetch({
        url: `${origin.url}/start`,
        checkUrl: (url) => {
          if (url.origin !== origin.url) throw new Error('undisclosed host');
        },
      }),
    ).rejects.toThrow('undisclosed host');
    expect(other.seen).toEqual([]);
  });

  it('never contacts a private address when the request forbids it', async () => {
    const internal = await server(ok);
    await expect(
      nodeHttpClient.fetch({ url: `${internal.url}/secret`, denyPrivateAddresses: () => true }),
    ).rejects.toThrow(/private or link-local/);
    await expect(
      nodeHttpClient.fetch({
        url: internal.url.replace('127.0.0.1', 'localhost'),
        denyPrivateAddresses: () => true,
      }),
    ).rejects.toThrow(/private or link-local/);
    expect(internal.seen).toEqual([]);
  });

  it('recognizes private, link-local and mapped addresses', () => {
    for (const address of [
      '127.0.0.1',
      '10.1.2.3',
      '172.20.0.1',
      '192.168.1.1',
      '169.254.169.254',
      '100.64.0.1',
      '::1',
      'fd00::1',
      'fe80::1',
      '::ffff:127.0.0.1',
      '::ffff:7f00:1',
    ])
      expect(isPrivateAddress(address), address).toBe(true);
    for (const address of ['93.184.216.34', '2606:4700::1111'])
      expect(isPrivateAddress(address), address).toBe(false);
  });
});
