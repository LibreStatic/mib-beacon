import { describe, expect, it, vi } from 'vitest';

import { ApplianceApiError, createApplianceApi, type EventSocket } from './index';

const reply = (status: number, body?: unknown, headers: Record<string, string> = {}) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status, headers });

describe('appliance API client', () => {
  it('sends CSRF, idempotency, and revision headers', async () => {
    const fetch = vi.fn(async (_url: string, _init?: RequestInit) =>
      reply(200, {}, { etag: '"7"' }),
    );
    const api = createApplianceApi({
      fetch: fetch as never,
      auth: { kind: 'cookie', cookie: () => 'mib_csrf=abc' },
      createKey: () => 'key-1',
    });
    const result = await api.call('updateUser', {
      params: { userId: 'u 1' },
      body: { enabled: false },
      ifMatch: 3,
    });
    expect(result.revision).toBe('7');
    expect(fetch.mock.calls[0]).toMatchObject([
      '/api/v1/users/u%201',
      { method: 'PATCH', headers: { 'x-csrf-token': 'abc', 'if-match': '"3"' } },
    ]);
    await api.call('createOidcProvider', { body: {} as never });
    expect(fetch.mock.calls[1]![1]!.headers).toMatchObject({ 'idempotency-key': 'key-1' });
  });

  it('reports refusals, uncertain outcomes, and aborts distinctly', async () => {
    const api = (fetch: typeof globalThis.fetch) =>
      createApplianceApi({ fetch, auth: { kind: 'bearer', token: 't' } });
    await expect(
      api(async () => reply(409, { error: { code: 'duplicate', message: 'no' } })).call(
        'listUsers',
      ),
    ).rejects.toMatchObject({ status: 409, code: 'duplicate', uncertain: false });
    const offline = api(async () => {
      throw new TypeError('offline');
    });
    await expect(offline.call('listUsers')).rejects.toMatchObject({ uncertain: true });
    const controller = new AbortController();
    controller.abort();
    await expect(
      offline.call('listUsers', { signal: controller.signal }),
    ).rejects.not.toBeInstanceOf(ApplianceApiError);
  });

  it('tolerates additive fields and refuses another major version', async () => {
    const version = (minimum: string, maximum: string) =>
      createApplianceApi({
        fetch: async () =>
          reply(200, {
            apiVersion: 'v1',
            clientVersions: { minimum, maximum },
            capabilities: [],
            addedLater: true,
          }),
        auth: { kind: 'bearer', token: 't' },
      }).checkCompatibility();
    await expect(version('1.0', '1.4')).resolves.toMatchObject({ apiVersion: 'v1' });
    await expect(version('2.0', '2.0')).rejects.toMatchObject({ code: 'incompatible_version' });
  });

  it('subscribes to events, resumes from the last one, and signals a resync', () => {
    const sent: string[] = [];
    const socket: EventSocket = {
      send: (data) => void sent.push(data),
      close: () => undefined,
      onopen: null,
      onmessage: null,
      onclose: null,
    };
    const onEvent = vi.fn();
    const onResync = vi.fn();
    let protocols: string[] = [];
    const stream = createApplianceApi({
      fetch,
      auth: { kind: 'cookie', cookie: () => 'mib_csrf=abc' },
    }).events({
      tenantId: 't',
      topics: ['traps'],
      cursor: 'e.1',
      createSocket: (_path, requested) => {
        protocols = requested;
        return socket;
      },
      onEvent,
      onResync,
    });
    expect(protocols).toContain('mibbeacon.csrf.abc');
    socket.onopen!();
    expect(JSON.parse(sent[0]!)).toMatchObject({ topics: ['traps'], cursor: 'e.1' });
    socket.onmessage!({ data: JSON.stringify({ type: 'event', event: { id: 'e.2' } }) });
    expect(onEvent).toHaveBeenCalledOnce();
    expect(stream.cursor()).toBe('e.2');
    socket.onmessage!({ data: JSON.stringify({ type: 'resync_required', cursor: 'f.0' }) });
    expect(onResync).toHaveBeenCalledOnce();
    expect(stream.cursor()).toBe('f.0');
  });
});
