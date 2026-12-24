import http from 'node:http';
import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  AuthService,
  AuthorizationService,
  ControlPlaneStore,
  hashPassword,
  ServiceAccountService,
  SessionService,
} from '@mibbeacon/control-plane';
import { createControlPlaneHttpHandler } from './control-plane-http';

async function fixture(metricsEnabled = false) {
  const store = new ControlPlaneStore();
  const key = randomBytes(32);
  const loginAuth = new AuthService(store, { encryptionKey: key, sleep: async () => {} });
  const identity = await loginAuth.createLocalIdentity({
    username: 'admin',
    displayName: 'Admin',
    password: 'correct horse battery staple',
  });
  const applianceAdmin = store.createIdentity({
    username: 'root',
    displayName: 'Root',
    applianceAdmin: true,
  });
  const adminPassword = await hashPassword('root password');
  store.setPasswordCredential({
    identityId: applianceAdmin.id,
    passwordHash: adminPassword.hash,
    parameters: adminPassword.parameters,
  });
  const tenant = store.createTenant({ slug: 'acme', name: 'Acme' });
  store.upsertMembership({ tenantId: tenant.id, identityId: identity.id, role: 'tenant-admin' });
  const sessions = new SessionService(store);
  const authorization = new AuthorizationService(store);
  const accounts = new ServiceAccountService(store, authorization);
  const serviceAccount = await accounts.create({
    issuerIdentityId: identity.id,
    tenantId: tenant.id,
    name: 'Test client',
    scopes: ['tenant.data.read'],
  });
  const csrfKey = randomBytes(32);
  const handler = createControlPlaneHttpHandler({
    store,
    auth: loginAuth,
    authorization,
    tenantKeyMasterKey: key,
    sessions,
    serviceAccounts: accounts,
    csrfKey,
    allowedOrigins: ['http://localhost:8899'],
    secureCookies: false,
    metricsEnabled,
  });
  const server = http.createServer((req, res) => void handler(req, res));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('no address');
  return {
    store,
    server,
    handler,
    url: `http://127.0.0.1:${address.port}`,
    identity,
    bearerToken: serviceAccount.token,
    adminPassword: 'root password',
  };
}

describe('control-plane HTTP boundary', () => {
  it('logs in, exposes session, and rotates/revokes opaque cookies', async () => {
    const f = await fixture();
    try {
      const login = await fetch(`${f.url}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ username: 'admin', password: 'correct horse battery staple' }),
      });
      expect(login.status).toBe(200);
      expect(login.headers.get('cache-control')).toBe('no-store');
      expect(login.headers.get('x-content-type-options')).toBe('nosniff');
      expect(login.headers.get('x-frame-options')).toBe('DENY');
      const cookies = login.headers.getSetCookie();
      expect(cookies.join(';')).toContain('HttpOnly');
      expect(cookies.join(';')).not.toContain('password');
      const cookie = cookies.map((x) => x.split(';')[0]).join('; ');
      const session = await fetch(`${f.url}/api/v1/auth/session`, { headers: { cookie } });
      expect(session.status).toBe(200);
      expect(session.headers.get('cache-control')).toBe('no-store');
      expect(session.headers.get('x-content-type-options')).toBe('nosniff');
      expect(session.headers.get('x-frame-options')).toBe('DENY');
      const csrf = cookies
        .find((x) => x.startsWith('mib_csrf='))!
        .split(';')[0]
        .split('=')[1];
      const logout = await fetch(`${f.url}/api/v1/auth/logout`, {
        method: 'POST',
        headers: { cookie, origin: 'http://localhost:8899', 'x-csrf-token': csrf! },
      });
      expect(logout.status).toBe(204);
      expect(logout.headers.get('cache-control')).toBe('no-store');
      expect(logout.headers.get('x-content-type-options')).toBe('nosniff');
      expect(logout.headers.get('x-frame-options')).toBe('DENY');
      expect((await fetch(`${f.url}/api/v1/auth/session`, { headers: { cookie } })).status).toBe(
        401,
      );
    } finally {
      await new Promise<void>((resolve) => f.server.close(() => resolve()));
      f.store.close();
    }
  });

  it('rejects missing origin/csrf and accepts bearer logout without cookie csrf', async () => {
    const f = await fixture();
    try {
      expect((await fetch(`${f.url}/api/v1/auth/logout`, { method: 'POST' })).status).toBe(403);
      expect(
        (
          await fetch(`${f.url}/api/v1/auth/logout`, {
            method: 'POST',
            headers: { authorization: `Bearer ${f.bearerToken}` },
          })
        ).status,
      ).toBe(204);
      expect(
        (
          await fetch(`${f.url}/api/v1/auth/logout`, {
            method: 'POST',
            headers: { authorization: 'Bearer mib_sa_invalid' },
          })
        ).status,
      ).toBe(401);
    } finally {
      await new Promise<void>((resolve) => f.server.close(() => resolve()));
      f.store.close();
    }
  });

  it('caps malformed and oversized JSON', async () => {
    const f = await fixture();
    try {
      expect(
        (
          await fetch(`${f.url}/api/v1/auth/login`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: '{',
          })
        ).status,
      ).toBe(400);
      expect(
        (
          await fetch(`${f.url}/api/v1/auth/login`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ username: 'x'.repeat(40_000), password: 'x' }),
          })
        ).status,
      ).toBe(413);
    } finally {
      await new Promise<void>((resolve) => f.server.close(() => resolve()));
      f.store.close();
    }
  });

  it('returns a controlled 400 for malformed Host and request URL values', async () => {
    const f = await fixture();
    try {
      const malformedHost = await new Promise<http.IncomingMessage>((resolve, reject) => {
        const request = http.request(
          f.url,
          { method: 'GET', headers: { host: '[' } },
          (response) => {
            resolve(response);
          },
        );
        request.on('error', reject);
        request.end();
      });
      expect(malformedHost.statusCode).toBe(400);
      expect(malformedHost.headers['cache-control']).toBe('no-store');
      expect(malformedHost.headers['x-frame-options']).toBe('DENY');
      await new Promise<void>((resolve) => malformedHost.on('end', resolve).resume());

      const malformedUrlRequest = {
        headers: { host: 'localhost' },
        method: 'GET',
        url: 'http://[',
        socket: { remoteAddress: '127.0.0.1' },
      } as unknown as http.IncomingMessage;
      const malformedUrlResponseState = {
        statusCode: 0,
        headers: {} as Record<string, string>,
        body: '',
      };
      const malformedUrlResponse = {
        writeHead(status: number, headers: Record<string, string>) {
          malformedUrlResponseState.statusCode = status;
          malformedUrlResponseState.headers = headers;
          return this;
        },
        end(body?: string) {
          malformedUrlResponseState.body = body ?? '';
          return this;
        },
      } as unknown as http.ServerResponse;
      await expect(f.handler(malformedUrlRequest, malformedUrlResponse)).resolves.toBe(true);
      expect(malformedUrlResponseState.statusCode).toBe(400);
      expect(malformedUrlResponseState.body).toBe(JSON.stringify({ error: 'invalid_request' }));
    } finally {
      await new Promise<void>((resolve) => f.server.close(() => resolve()));
      f.store.close();
    }
  });

  it('exposes authenticated, tenant-scoped v1 discovery without leaking sibling tenants', async () => {
    const f = await fixture();
    try {
      expect((await fetch(`${f.url}/health/live`)).status).toBe(200);
      expect((await fetch(`${f.url}/api/v1/health`)).status).toBe(200);
      expect((await fetch(`${f.url}/api/v1/openapi.json`)).status).toBe(401);
      const openApi = await fetch(`${f.url}/api/v1/openapi.json`, {
        headers: { authorization: `Bearer ${f.bearerToken}` },
      });
      expect(openApi.status).toBe(200);
      expect(openApi.headers.get('content-type')).toContain('application/vnd.oai.openapi+json');
      const openApiBody = await openApi.json();
      expect(openApiBody.openapi).toBe('3.1.0');
      expect(openApiBody.paths['/api/v1/tenants/{tenantId}']).toBeDefined();
      expect(JSON.stringify(openApiBody)).not.toContain('tenantKey');
      expect(JSON.stringify(openApiBody)).not.toContain('password battery');
      const list = await fetch(`${f.url}/api/v1/tenants`, {
        headers: { authorization: `Bearer ${f.bearerToken}` },
      });
      expect(list.status).toBe(200);
      expect((await list.json()).items).toHaveLength(1);
      const unknownTenant = await fetch(
        `${f.url}/api/v1/tenants/00000000-0000-4000-8000-000000000099`,
        { headers: { authorization: `Bearer ${f.bearerToken}` } },
      );
      expect(unknownTenant.status).toBe(404);
      const unauthenticated = await fetch(`${f.url}/api/v1/me`);
      expect(unauthenticated.status).toBe(401);
      expect((await unauthenticated.json()).error).toMatchObject({ code: 'unauthorized' });
    } finally {
      await new Promise<void>((resolve) => f.server.close(() => resolve()));
      f.store.close();
    }
  });

  it('keeps readiness and metrics admin-only and metrics disabled by default', async () => {
    const f = await fixture();
    try {
      expect((await fetch(`${f.url}/api/v1/health/ready`)).status).toBe(401);
      expect((await fetch(`${f.url}/metrics`)).status).toBe(404);
      const login = await fetch(`${f.url}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ username: 'root', password: f.adminPassword }),
      });
      const cookie = login.headers
        .getSetCookie()
        .map((x) => x.split(';')[0])
        .join('; ');
      const ready = await fetch(`${f.url}/api/v1/health/ready`, { headers: { cookie } });
      expect(ready.status).toBe(200);
      const body = await ready.json();
      expect(body).toMatchObject({
        apiVersion: 'v1',
        status: 'ready',
        checks: { controlPlane: 'ok' },
      });
      expect(JSON.stringify(body)).not.toContain('Acme');
    } finally {
      await new Promise<void>((resolve) => f.server.close(() => resolve()));
      f.store.close();
    }
  });

  it('serves aggregate metrics only after the explicit metrics opt-in and admin login', async () => {
    const f = await fixture(true);
    try {
      expect((await fetch(`${f.url}/metrics`)).status).toBe(401);
      const login = await fetch(`${f.url}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ username: 'root', password: f.adminPassword }),
      });
      const cookie = login.headers
        .getSetCookie()
        .map((x) => x.split(';')[0])
        .join('; ');
      const metrics = await fetch(`${f.url}/metrics`, { headers: { cookie } });
      expect(metrics.status).toBe(200);
      expect(metrics.headers.get('content-type')).toContain('text/plain');
      expect(await metrics.text()).toContain('mibbeacon_control_plane_ready 1');
    } finally {
      await new Promise<void>((resolve) => f.server.close(() => resolve()));
      f.store.close();
    }
  });

  it('requires appliance-admin session and CSRF integrity to create a tenant', async () => {
    const f = await fixture();
    try {
      const login = await fetch(`${f.url}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ username: 'root', password: f.adminPassword }),
      });
      expect(login.status).toBe(200);
      const cookies = login.headers.getSetCookie();
      const cookie = cookies.map((x) => x.split(';')[0]).join('; ');
      const csrf = cookies
        .find((x) => x.startsWith('mib_csrf='))!
        .split(';')[0]
        .split('=')[1]!;
      const created = await fetch(`${f.url}/api/v1/tenants`, {
        method: 'POST',
        headers: {
          cookie,
          origin: 'http://localhost:8899',
          'x-csrf-token': csrf,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ slug: 'new-tenant', name: 'New Tenant' }),
      });
      expect(created.status).toBe(201);
      const createdBody = await created.json();
      expect(createdBody.tenant.slug).toBe('new-tenant');
      expect(f.store.getTenantKeyEnvelope(createdBody.tenant.id)).toMatchObject({ keyVersion: 1 });
      const missingCsrf = await fetch(`${f.url}/api/v1/tenants`, {
        method: 'POST',
        headers: { cookie, origin: 'http://localhost:8899', 'content-type': 'application/json' },
        body: JSON.stringify({ slug: 'blocked', name: 'Blocked' }),
      });
      expect(missingCsrf.status).toBe(403);
    } finally {
      await new Promise<void>((resolve) => f.server.close(() => resolve()));
      f.store.close();
    }
  });
});
