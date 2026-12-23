import { lookup } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';
import { createFetchHttpClient } from '../fetch-http';
import { TransportError, type TransportErrorStage } from '../errors';
import type { HttpClient } from '../types';

const privateRanges = new BlockList();
for (const [network, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['224.0.0.0', 3],
] as const)
  privateRanges.addSubnet(network, prefix, 'ipv4');
for (const [network, prefix] of [
  ['::', 127],
  ['64:ff9b::', 96],
  ['fc00::', 7],
  ['fe80::', 10],
  ['ff00::', 8],
] as const)
  privateRanges.addSubnet(network, prefix, 'ipv6');

export function isPrivateAddress(address: string): boolean {
  const family = isIP(address);
  return family === 0 || privateRanges.check(address, family === 6 ? 'ipv6' : 'ipv4');
}

async function assertPublicHost(url: URL): Promise<void> {
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const addresses = isIP(host)
    ? [host]
    : (await lookup(host, { all: true })).map((entry) => entry.address);
  if (addresses.some(isPrivateAddress))
    throw new Error(`${url.host} is a private or link-local address and is not authorized`);
}

const client = createFetchHttpClient({ assertPublicHost });

export const nodeHttpClient: HttpClient = {
  async fetch(req) {
    try {
      return await client.fetch(req);
    } catch (error) {
      throw classify(error, req.signal);
    }
  },
};

/** Attach the failing stage to network errors raised by the platform fetch. */
export function classify(error: unknown, signal?: AbortSignal): unknown {
  if (!(error instanceof Error) || error instanceof TransportError || signal?.aborted) return error;
  if (error.name === 'AbortError')
    return new TransportError('request timed out', 'timeout', undefined, { cause: error });
  const cause = error.cause as { code?: string; message?: string } | undefined;
  if (!cause) return error;
  const code = cause.code ?? '';
  const stage: TransportErrorStage = /CERT|TLS|SSL|SELF_SIGNED|UNABLE_TO_VERIFY/.test(code)
    ? 'tls-host-key'
    : /TIMEOUT|TIMEDOUT/.test(code)
      ? 'timeout'
      : 'connect';
  return new TransportError(
    `${error.message}: ${cause.message ?? code}`,
    stage,
    undefined,
    { cause: error },
  );
}
