import { describe, expect, it } from 'vitest';
import type { HttpClient, HttpRequest, HttpResponse } from '@mibbeacon/transport';
import { parseDavMultistatus, WebDavSource } from './webdav';
import type { WebDavSourceConfig } from './types';

class FixtureHttp implements HttpClient {
  requests: HttpRequest[] = [];
  constructor(readonly responses: Record<string, Partial<HttpResponse>>) {}
  async fetch(request: HttpRequest): Promise<HttpResponse> {
    this.requests.push(request);
    return { status: 404, ok: false, headers: {}, text: '', bytes: 0, ...this.responses[request.url] };
  }
}

const XML = `<?xml version="1.0"?><D:multistatus xmlns:D="DAV:">
  <D:response><D:href>/dav/</D:href><D:propstat><D:prop><D:resourcetype><D:collection/></D:resourcetype></D:prop></D:propstat></D:response>
  <D:response><D:href>./IF-MIB.mib</D:href><D:propstat><D:prop><D:getcontentlength>34</D:getcontentlength><D:getlastmodified>Wed, 01 Jan 2025 00:00:00 GMT</D:getlastmodified></D:prop></D:propstat></D:response>
</D:multistatus>`;

const CONFIG: WebDavSourceConfig = {
  id: 'dav', kind: 'webdav', name: 'DAV', enabled: true, priority: 1,
  baseUrl: 'https://dav.example', root: '/dav/',
  auth: { authKind: 'basic', username: 'reader', passwordRef: 'pw' },
};

describe('parseDavMultistatus', () => {
  it('parses DAV namespaces by local name and preserves depth entries', () => {
    expect(parseDavMultistatus(XML)).toEqual([
      { name: 'dav', path: '/dav/', kind: 'directory' },
      { name: 'IF-MIB.mib', path: './IF-MIB.mib', kind: 'file', size: 34, modifiedAt: Date.parse('Wed, 01 Jan 2025 00:00:00 GMT') },
    ]);
  });

  it('rejects DTD/entity syntax and response floods', () => {
    expect(() => parseDavMultistatus('<!DOCTYPE x [<!ENTITY x SYSTEM "file:///etc/passwd">]><x/>')).toThrow(/forbidden/i);
    const flood = `<D:multistatus xmlns:D="DAV:">${'<D:response><D:href>x</D:href></D:response>'.repeat(1001)}</D:multistatus>`;
    expect(() => parseDavMultistatus(flood)).toThrow(/response count/i);
    expect(() => parseDavMultistatus(XML, 10)).toThrow(/exceeds/);
  });
});

describe('WebDavSource', () => {
  it('uses authenticated PROPFIND depth 1, resolves relative hrefs, then validates GET', async () => {
    const content = 'IF-MIB DEFINITIONS ::= BEGIN\nEND';
    const http = new FixtureHttp({
      'https://dav.example/dav/': { status: 207, ok: true, text: XML },
      'https://dav.example/dav/IF-MIB.mib': { status: 200, ok: true, text: content },
    });
    const source = new WebDavSource(CONFIG, http, async (ref) => ref === 'pw' ? 'secret' : null);
    await expect(source.fetch('IF-MIB')).resolves.toMatchObject({ status: 'found', location: 'https://dav.example/dav/IF-MIB.mib' });
    expect(http.requests[0]).toMatchObject({ method: 'PROPFIND', body: '', headers: { Depth: '1', Authorization: 'Basic cmVhZGVyOnNlY3JldA==' } });
    expect((http.requests[1]?.headers ?? {}).Authorization).toBe('Basic cmVhZGVyOnNlY3JldA==');
  });

  it('supports Depth 0 and rejects traversal or cross-origin hrefs', async () => {
    const http = new FixtureHttp({ 'https://dav.example/dav/': { status: 207, ok: true, text: XML } });
    const source = new WebDavSource({ ...CONFIG, auth: { authKind: 'none' } }, http);
    await source.browse('', 0);
    expect(http.requests[0]).toMatchObject({ method: 'PROPFIND', headers: { Depth: '0' } });
    await expect(source.browse('../secret')).rejects.toThrow(/traversal/i);
    const external = '<multistatus><response><href>https://evil.example/x</href></response></multistatus>';
    http.responses['https://dav.example/dav/'] = { status: 207, ok: true, text: external };
    await expect(source.fetch('X')).rejects.toThrow(/origin|root/i);
  });

  it('propagates cancellation and leaves redirect/TLS failures to the HTTP seam', async () => {
    const http = new FixtureHttp({ 'https://dav.example/dav/': { status: 207, ok: true, text: XML } });
    const source = new WebDavSource({ ...CONFIG, auth: { authKind: 'none' } }, http);
    const controller = new AbortController();
    await source.fetch('NO-MIB', { signal: controller.signal });
    expect(http.requests[0]?.signal).toBe(controller.signal);
    const failing: HttpClient = { fetch: async () => { throw new Error('TLS certificate'); } };
    await expect(new WebDavSource({ ...CONFIG, auth: { authKind: 'none' } }, failing).fetch('X')).rejects.toThrow('TLS');
  });
});
