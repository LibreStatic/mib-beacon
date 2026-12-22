import { randomBytes } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { AuthService } from './auth-service';
import { ControlPlaneStore } from './store';
import { totpCode } from './totp';

function service(store: ControlPlaneStore, now: () => number = () => 1_710_000_000_000, sleeps: number[] = []): AuthService {
  return new AuthService(store, {
    encryptionKey: randomBytes(32),
    now,
    sleep: async (milliseconds) => { sleeps.push(milliseconds); },
  });
}

describe('local authentication service', () => {
  it('creates Argon2id credentials and issues an opaque session', async () => {
    const store = new ControlPlaneStore();
    try {
      const auth = service(store);
      const identity = await auth.createLocalIdentity({ username: ' Admin ', displayName: 'Admin', password: 'correct horse battery staple' });
      expect(store.getPasswordCredential(identity.id)?.passwordHash).toMatch(/^\$argon2id\$/);
      expect(store.getPasswordCredential(identity.id)?.passwordHash).not.toContain('correct horse');
      const result = await auth.login({ username: 'admin', password: 'correct horse battery staple', ipAddress: '192.0.2.1' });
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.sessionToken).toHaveLength(43);
        expect(store.getSessionByToken(result.sessionToken)?.tokenHash).not.toBe(result.sessionToken);
        expect(auth.validateSession(result.sessionToken)?.identityId).toBe(identity.id);
      }
    } finally {
      store.close();
    }
  });

  it('requires TOTP, prevents replay, supports one-use recovery codes, and revokes sessions on factor change', async () => {
    const store = new ControlPlaneStore();
    try {
      let now = 1_710_000_000_000;
      const auth = service(store, () => now);
      const identity = await auth.createLocalIdentity({ username: 'admin', displayName: 'Admin', password: 'correct horse battery staple' });
      const before = await auth.login({ username: 'admin', password: 'correct horse battery staple', ipAddress: '192.0.2.2' });
      expect(before.ok).toBe(true);
      const configured = auth.configureTotp(identity.id);
      if (before.ok) expect(auth.validateSession(before.sessionToken)).toBeNull();
      const challenge = await auth.login({ username: 'admin', password: 'correct horse battery staple', ipAddress: '192.0.2.2' });
      expect(challenge).toEqual({ ok: false, reason: 'factor_required', identityId: identity.id });
      const code = totpCode(configured.secret, now);
      const success = await auth.login({ username: 'admin', password: 'correct horse battery staple', totpCode: code, ipAddress: '192.0.2.2' });
      expect(success.ok).toBe(true);
      const replay = await auth.login({ username: 'admin', password: 'correct horse battery staple', totpCode: code, ipAddress: '192.0.2.3' });
      expect(replay).toEqual({ ok: false, reason: 'invalid_credentials' });
      now += 30_000;
      const recovery = await auth.login({ username: 'admin', password: 'correct horse battery staple', recoveryCode: configured.recoveryCodes[0], ipAddress: '192.0.2.4' });
      expect(recovery.ok).toBe(true);
      const recoveryReplay = await auth.login({ username: 'admin', password: 'correct horse battery staple', recoveryCode: configured.recoveryCodes[0], ipAddress: '192.0.2.5' });
      expect(recoveryReplay).toEqual({ ok: false, reason: 'invalid_credentials' });
      expect(store.listAuditEvents().some((event) => event.action === 'identity.totp.enable')).toBe(true);
    } finally {
      store.close();
    }
  });

  it('rate-limits the normalized account and IP without exposing account existence', async () => {
    const store = new ControlPlaneStore();
    try {
      const sleeps: number[] = [];
      const auth = service(store, undefined, sleeps);
      const first = await auth.login({ username: 'Missing', password: 'wrong password', ipAddress: '192.0.2.9' });
      const second = await auth.login({ username: ' missing ', password: 'wrong password', ipAddress: '192.0.2.9' });
      expect(first).toEqual({ ok: false, reason: 'invalid_credentials' });
      expect(second).toEqual({ ok: false, reason: 'rate_limited' });
      expect(sleeps[0]).toBeGreaterThan(0);
      expect(sleeps[0]).toBeLessThanOrEqual(5_000);
    } finally {
      store.close();
    }
  });

  it('normalizes a concurrent TOTP replay loser to invalid credentials', async () => {
    const store = new ControlPlaneStore();
    try {
      let now = 1_710_000_000_000;
      const auth = service(store, () => now);
      const identity = await auth.createLocalIdentity({ username: 'admin', displayName: 'Admin', password: 'correct horse battery staple' });
      const configured = auth.configureTotp(identity.id);
      const update = vi.spyOn(store, 'tryUpdateTotpLastAcceptedStep').mockReturnValue(false);
      const result = await auth.login({ username: 'admin', password: 'correct horse battery staple', totpCode: totpCode(configured.secret, now), ipAddress: '192.0.2.10' });
      expect(result).toEqual({ ok: false, reason: 'invalid_credentials' });
      expect(update).toHaveBeenCalledOnce();
      now += 30_000;
    } finally {
      store.close();
    }
  });
});
