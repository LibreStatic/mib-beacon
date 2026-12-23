/**
 * The part of `fetch` the HTTP client needs, over `node:http`, so that the connection is
 * made to an address the destination guard has accepted. The platform `fetch` resolves the
 * name itself and cannot be told which address to use.
 */
import http from 'node:http';
import https from 'node:https';
import { isIP } from 'node:net';
import { pipeline, Readable } from 'node:stream';
import { createBrotliDecompress, createGunzip, createInflate } from 'node:zlib';
import type { DestinationGuard } from './destinations';

const DECODERS = {
  gzip: createGunzip,
  'x-gzip': createGunzip,
  deflate: createInflate,
  br: createBrotliDecompress,
} as const;

export function createGuardedFetch(
  guard: DestinationGuard,
  restriction: { publicOnly?: boolean } = {},
): typeof fetch {
  return (async (input: string | URL, init: RequestInit = {}) => {
    const url = new URL(String(input));
    if (url.username || url.password) throw new Error('URLs must not carry credentials');
    const host = url.hostname.replace(/^\[|\]$/g, '');
    // An address literal is never looked up.
    if (isIP(host)) await guard.resolve(host, restriction);
    const body = init.body == null ? undefined : Buffer.from(init.body as string);
    return await new Promise<Response>((resolve, reject) => {
      const request = (url.protocol === 'https:' ? https : http).request(
        url,
        {
          method: init.method ?? 'GET',
          headers: {
            'accept-encoding': 'gzip, deflate, br',
            ...(init.headers as Record<string, string> | undefined),
            ...(body ? { 'content-length': String(body.length) } : {}),
          },
          signal: init.signal ?? undefined,
          // A pooled connection would skip the check.
          agent: false,
          lookup: guard.lookupFor(restriction),
        },
        (response) => {
          try {
            resolve(toResponse(init.method, response));
          } catch (error) {
            response.destroy();
            reject(error);
          }
        },
      );
      request.on('error', (error) =>
        reject(
          init.signal?.aborted
            ? Object.assign(new Error('This operation was aborted'), { name: 'AbortError' })
            : new TypeError('fetch failed', { cause: error }),
        ),
      );
      request.end(body);
    });
  }) as typeof fetch;
}

function toResponse(method: string | undefined, response: http.IncomingMessage): Response {
  const headers = new Headers();
  for (let index = 0; index < response.rawHeaders.length; index += 2)
    headers.append(response.rawHeaders[index]!, response.rawHeaders[index + 1]!);
  const status = response.statusCode ?? 0;
  if (method === 'HEAD' || [101, 204, 205, 304].includes(status)) {
    response.resume();
    return new Response(null, { status, headers });
  }
  const encoding = String(response.headers['content-encoding'] ?? '').toLowerCase();
  const decoder = DECODERS[encoding as keyof typeof DECODERS];
  const stream = decoder ? pipeline(response, decoder(), () => undefined) : response;
  return new Response(Readable.toWeb(stream) as ReadableStream<Uint8Array>, { status, headers });
}
