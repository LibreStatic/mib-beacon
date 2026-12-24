import { mkdtemp, readFile, stat } from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BootstrapService,
  BOOTSTRAP_ROUTE,
  BOOTSTRAP_TOKEN_BYTES,
  BOOTSTRAP_TTL_MS,
  createBootstrapRequestHandler,
} from './bootstrap';
import { ControlPlaneStore } from '@mibbeacon/control-plane';

async function fixture() {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'mibbeacon-bootstrap-'));
  let now = 1_710_000_000_000;
  const store = new ControlPlaneStore(':memory:', () => now);
  const service = new BootstrapService(store, {
    tokenFilePath: path.join(directory, 'bootstrap.token'),
    now: () => now,
  });
  return {
    directory,
    store,
    service,
    advance: (milliseconds: number) => {
      now += milliseconds;
    },
  };
}

describe('appliance bootstrap', () => {
  it('requires explicit mode and writes a root-readable one-time token without logging it', async () => {
    const { store, service, directory } = await fixture();
    try {
      expect((await service.start(false)).enabled).toBe(false);
      const started = await service.start(true);
      expect(started.enabled).toBe(true);
      expect(started.expiresAt).toBe(1_710_000_000_000 + BOOTSTRAP_TTL_MS);
      const tokenFile = path.join(directory, 'bootstrap.token');
      const file = await stat(tokenFile);
      expect(file.mode & 0o777).toBe(0o600);
      const payload = JSON.parse(await readFile(tokenFile, 'utf8')) as {
        token: string;
        expiresAt: number;
      };
      expect(Buffer.from(payload.token, 'base64url')).toHaveLength(BOOTSTRAP_TOKEN_BYTES);
      expect(payload.token).not.toContain('MIB Beacon');
      expect(await service.start(true)).toMatchObject({
        enabled: true,
        expiresAt: started.expiresAt,
      });
    } finally {
      store.close();
    }
  });

  it('atomically consumes the token and creates the first local appliance-admin', async () => {
    const { store, service, directory } = await fixture();
    try {
      await service.start(true);
      const token = JSON.parse(await readFile(path.join(directory, 'bootstrap.token'), 'utf8')) as {
        token: string;
      };
      const results = await Promise.all([
        service.consume({
          token: token.token,
          username: 'admin',
          displayName: 'Admin',
          password: 'correct horse battery staple',
        }),
        service.consume({
          token: token.token,
          username: 'second',
          displayName: 'Second',
          password: 'another correct battery staple',
        }),
      ]);
      expect(results.filter((result) => result.ok)).toHaveLength(1);
      expect(store.listIdentities()).toHaveLength(1);
      const identity = store.listIdentities()[0]!;
      expect(identity.kind).toBe('local');
      expect(identity.applianceAdmin).toBe(true);
      expect(identity.breakGlass).toBe(true);
      expect((await service.start(true)).enabled).toBe(false);
    } finally {
      store.close();
    }
  });

  it('rejects expired tokens and protects the designated break-glass identity', async () => {
    const { store, service, directory, advance } = await fixture();
    try {
      const started = await service.start(true);
      const token = JSON.parse(await readFile(path.join(directory, 'bootstrap.token'), 'utf8')) as {
        token: string;
      };
      advance(BOOTSTRAP_TTL_MS + 1);
      expect(
        (
          await service.consume({
            token: token.token,
            username: 'admin',
            displayName: 'Admin',
            password: 'correct horse battery staple',
          })
        ).ok,
      ).toBe(false);
      expect((await service.start(true)).expiresAt).toBeGreaterThan(started.expiresAt!);

      const fresh = JSON.parse(await readFile(path.join(directory, 'bootstrap.token'), 'utf8')) as {
        token: string;
      };
      const created = await service.consume({
        token: fresh.token,
        username: 'admin',
        displayName: 'Admin',
        password: 'correct horse battery staple',
      });
      expect(created.ok).toBe(true);
      if (!created.ok) return;
      const replacement = store.createIdentity({
        username: 'replacement',
        displayName: 'Replacement',
        kind: 'local',
        applianceAdmin: true,
      });
      expect(() => store.setIdentityKind(created.identity.id, 'oidc')).toThrow(/break-glass/i);
      expect(() => store.setIdentityEnabled(created.identity.id, false)).toThrow(/replacement/i);
      const disabled = store.disableBreakGlassIdentity({
        identityId: created.identity.id,
        replacementIdentityId: replacement.id,
        confirmation: 'replacement',
      });
      expect(disabled.enabled).toBe(false);
      // The protection and an audit record move with the replacement.
      expect(store.getIdentity(replacement.id)?.breakGlass).toBe(true);
      expect(store.listAuditEvents().map((event) => event.action)).toContain(
        'identity.break-glass.disable',
      );
      expect(() => store.setIdentityEnabled(replacement.id, false)).toThrow(/replacement/i);
    } finally {
      store.close();
    }
  });

  it('accepts credentials only in the explicit setup route and disables it after success', async () => {
    const { store, service, directory } = await fixture();
    let enabled = true;
    const handler = createBootstrapRequestHandler(
      service,
      () => enabled,
      () => {
        enabled = false;
      },
    );
    const server = http.createServer((req, res) => {
      void handler(req, res).then((handled) => {
        if (!handled) res.writeHead(404).end();
      });
    });
    try {
      await service.start(true);
      const token = JSON.parse(await readFile(path.join(directory, 'bootstrap.token'), 'utf8')) as {
        token: string;
      };
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
      const address = server.address();
      if (!address || typeof address === 'string')
        throw new Error('Test server did not bind to a TCP port.');
      const response = await fetch(`http://127.0.0.1:${address.port}${BOOTSTRAP_ROUTE}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          token: token.token,
          username: 'admin',
          displayName: 'Admin',
          password: 'correct horse battery staple',
        }),
      });
      const text = await response.text();
      expect(response.status).toBe(201);
      expect(text).toContain('identityId');
      expect(text).not.toContain(token.token);
      expect(enabled).toBe(false);
      const closed = await fetch(`http://127.0.0.1:${address.port}${BOOTSTRAP_ROUTE}`, {
        method: 'POST',
      });
      expect(closed.status).toBe(410);
      expect(await service.start(true)).toMatchObject({
        enabled: false,
        reason: 'already_configured',
      });
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      store.close();
    }
  });
});
