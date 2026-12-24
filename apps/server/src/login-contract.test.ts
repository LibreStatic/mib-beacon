import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  AuthService,
  AuthorizationService,
  ControlPlaneStore,
  SessionService,
} from '@mibbeacon/control-plane';
import { createControlPlaneHttpHandler } from './control-plane-http';
import { CONTROL_PLANE_OPENAPI_DOCUMENT as document } from './control-plane-openapi';

const login = document.paths['/api/v1/auth/login'].post;

describe('login contract', () => {
  it('documents every body field that the handler reads', () => {
    const source = readFileSync(path.join(import.meta.dirname, 'control-plane-http.ts'), 'utf8');
    const start = source.indexOf('const username = stringValue(body.username)');
    const read = [...source.slice(start, start + 900).matchAll(/body\.(\w+)/g)].map((m) => m[1]!);
    expect(Object.keys(document.components.schemas.LoginRequest.properties).sort()).toEqual(
      [...new Set(read)].sort(),
    );
  });

  it('documents every status that sign-in attempts produce', async () => {
    const store = new ControlPlaneStore();
    const key = randomBytes(32);
    const auth = new AuthService(store, { encryptionKey: key, sleep: async () => {} });
    await auth.createLocalIdentity({
      username: 'admin',
      displayName: 'Admin',
      password: 'correct horse battery staple',
    });
    const handler = createControlPlaneHttpHandler({
      store,
      auth,
      authorization: new AuthorizationService(store),
      sessions: new SessionService(store),
      tenantKeyMasterKey: key,
      csrfKey: key,
      allowedOrigins: [],
      secureCookies: false,
    });
    const server = http.createServer((req, res) => void handler(req, res));
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as { port: number };
    const attempt = async (body: unknown, type = 'application/json') =>
      (
        await fetch(`http://127.0.0.1:${port}/api/v1/auth/login`, {
          method: 'POST',
          headers: { 'content-type': type },
          body: JSON.stringify(body),
        })
      ).status;
    try {
      const statuses = [
        await attempt({ username: 'admin', password: 'correct horse battery staple' }),
        await attempt({}),
        await attempt({ username: 'admin' }, 'text/plain'),
      ];
      for (let index = 0; index < 6; index += 1)
        statuses.push(await attempt({ username: 'admin', password: 'wrong password value' }));
      expect(statuses).toContain(429);
      for (const status of new Set(statuses))
        expect(Object.keys(login.responses), `status ${status}`).toContain(String(status));
    } finally {
      server.close();
      store.close();
    }
  }, 60_000);
});
