import type { HttpClient, HttpRequest, HttpResponse } from './types';
import { USER_AGENT } from './types';

const DEFAULT_TIMEOUT = 15_000;
const DEFAULT_MAX_BYTES = 5 * 1024 * 1024;
const MAX_REDIRECTS = 10;
const REDIRECTS = new Set([301, 302, 303, 307, 308]);

export interface FetchHttpClientOptions {
  /** Must honour `redirect: 'manual'` by returning the 3xx response itself. */
  fetch?: typeof fetch;
  /** Reject when the host of the URL is loopback, private, or link-local. */
  assertPublicHost?: (url: URL) => Promise<void>;
}

/**
 * Capped HTTP client that follows redirects itself: every hop can be refused,
 * and caller headers never travel to an origin other than the requested one.
 */
export function createFetchHttpClient(options: FetchHttpClientOptions = {}): HttpClient {
  return {
    async fetch(req: HttpRequest): Promise<HttpResponse> {
      const fetchImpl = options.fetch ?? fetch;
      const controller = new AbortController();
      const abortFromCaller = () => controller.abort();
      if (req.signal?.aborted) controller.abort();
      else req.signal?.addEventListener('abort', abortFromCaller, { once: true });
      const timeout = setTimeout(() => controller.abort(), req.timeoutMs ?? DEFAULT_TIMEOUT);
      try {
        let url = new URL(req.url);
        const origin = url.origin;
        let method: string = req.method ?? 'GET';
        let body = req.body;
        let sameOrigin = true;
        for (let hop = 0; ; hop += 1) {
          if (url.protocol !== 'http:' && url.protocol !== 'https:')
            throw new Error(`unsupported URL protocol ${url.protocol}`);
          req.checkUrl?.(url);
          if (req.denyPrivateAddresses?.(url)) {
            if (!options.assertPublicHost)
              throw new Error('private network protection is unavailable on this host');
            await options.assertPublicHost(url);
          }
          const res = await fetchImpl(url.toString(), {
            method,
            headers: { 'User-Agent': USER_AGENT, ...(sameOrigin ? req.headers : {}) },
            body,
            signal: controller.signal,
            redirect: 'manual',
          });
          const location = REDIRECTS.has(res.status) ? res.headers.get('location') : null;
          if (location) {
            await res.body?.cancel().catch(() => undefined);
            if (hop >= MAX_REDIRECTS) throw new Error('too many redirects');
            const next = new URL(location, url);
            if (next.origin !== origin) {
              sameOrigin = false;
              body = undefined;
            }
            if (res.status === 303 || (method === 'POST' && res.status < 303)) {
              method = 'GET';
              body = undefined;
            }
            url = next;
            continue;
          }
          const buf = await readCapped(res, req.maxBytes ?? DEFAULT_MAX_BYTES);
          const headers: Record<string, string> = {};
          res.headers.forEach((v, k) => (headers[k] = v));
          return {
            status: res.status,
            ok: res.ok,
            headers,
            text: new TextDecoder().decode(buf),
            bytes: buf.byteLength,
          };
        }
      } finally {
        clearTimeout(timeout);
        req.signal?.removeEventListener('abort', abortFromCaller);
      }
    },
  };
}

async function readCapped(res: Response, maxBytes: number): Promise<Uint8Array> {
  if (!res.body) {
    const ab = await res.arrayBuffer();
    if (ab.byteLength > maxBytes) throw new Error(`response exceeds ${maxBytes} bytes`);
    return new Uint8Array(ab);
  }
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new Error(`response exceeds ${maxBytes} bytes`);
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}
