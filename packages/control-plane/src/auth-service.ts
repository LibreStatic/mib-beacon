import { randomBytes } from 'node:crypto';
import {
  generateRecoveryCodes,
  generateTotpSecret,
  decryptTotpSecret,
  encryptTotpSecret,
  hashRecoveryCode,
  verifyRecoveryCode,
  verifyTotpCode,
} from './totp';
import { hashPassword, verifyPassword } from './passwords';
import type { ControlPlaneStore, ControlIdentity, ControlSession } from './store';

export const DEFAULT_IDLE_SESSION_MS = 12 * 60 * 60 * 1_000;
export const DEFAULT_ABSOLUTE_SESSION_MS = 7 * 24 * 60 * 60 * 1_000;

export interface AuthServiceOptions {
  encryptionKey: Uint8Array;
  now?: () => number;
  sleep?: (milliseconds: number) => Promise<void>;
  idleSessionMs?: number;
  absoluteSessionMs?: number;
  maxFailures?: number;
  rateWindowMs?: number;
  maxDelayMs?: number;
}

export interface LoginInput {
  username: string;
  password: string;
  ipAddress: string;
  totpCode?: string;
  recoveryCode?: string;
  tenantId?: string | null;
  requestId?: string | null;
}

export type LoginResult =
  | { ok: true; identity: ControlIdentity; session: ControlSession; sessionToken: string }
  | { ok: false; reason: 'invalid_credentials' | 'rate_limited' }
  | { ok: false; reason: 'factor_required'; identityId: string };

interface RateState {
  failures: number;
  firstFailureAt: number;
  nextAllowedAt: number;
}

const dummyPasswordHash = hashPassword('mib-beacon-dummy-password-value');

/** Local authentication orchestration. Only opaque session tokens leave this service. */
export class AuthService {
  private readonly now: () => number;
  private readonly sleep: (milliseconds: number) => Promise<void>;
  private readonly idleSessionMs: number;
  private readonly absoluteSessionMs: number;
  private readonly maxFailures: number;
  private readonly rateWindowMs: number;
  private readonly maxDelayMs: number;
  private readonly rates = new Map<string, RateState>();

  constructor(private readonly store: ControlPlaneStore, private readonly options: AuthServiceOptions) {
    if (options.encryptionKey.byteLength !== 32) throw new Error('Auth encryption key must be exactly 32 bytes.');
    this.now = options.now ?? Date.now;
    this.sleep = options.sleep ?? ((milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)));
    this.idleSessionMs = options.idleSessionMs ?? DEFAULT_IDLE_SESSION_MS;
    this.absoluteSessionMs = options.absoluteSessionMs ?? DEFAULT_ABSOLUTE_SESSION_MS;
    this.maxFailures = options.maxFailures ?? 5;
    this.rateWindowMs = options.rateWindowMs ?? 15 * 60 * 1_000;
    this.maxDelayMs = options.maxDelayMs ?? 5_000;
  }

  async createLocalIdentity(input: { username: string; displayName: string; password: string }): Promise<ControlIdentity> {
    const record = await hashPassword(input.password);
    return this.store.transaction(() => {
      const identity = this.store.createIdentity({ username: input.username, displayName: input.displayName, kind: 'local' });
      this.store.setPasswordCredential({ identityId: identity.id, passwordHash: record.hash, parameters: record.parameters });
      this.audit(identity.id, 'identity.password.create', 'success', null, 'identity', identity.id);
      return identity;
    });
  }

  async setPassword(identityId: string, password: string, requestId?: string | null): Promise<void> {
    const record = await hashPassword(password);
    this.store.transaction(() => {
      this.requireLocalIdentity(identityId);
      this.store.setPasswordCredential({ identityId, passwordHash: record.hash, parameters: record.parameters });
      this.store.revokeOtherSessions(identityId);
      this.audit(identityId, 'identity.password.change', 'success', requestId ?? null, 'identity', identityId);
    });
  }

  configureTotp(identityId: string, requestId?: string | null): { secret: string; recoveryCodes: string[] } {
    const secret = generateTotpSecret();
    const recoveryCodes = generateRecoveryCodes();
    this.store.transaction(() => {
      this.requireLocalIdentity(identityId);
      const encrypted = encryptTotpSecret(secret, this.options.encryptionKey, this.now());
      this.store.setTotpFactor({ identityId, encryptedSecret: encrypted.ciphertext, enabled: true, lastAcceptedStep: null });
      this.store.replaceRecoveryCodes({ identityId, codeHashes: recoveryCodes.map((code) => encodeRecoveryHash(hashRecoveryCode(code))) });
      this.store.revokeOtherSessions(identityId);
      this.audit(identityId, 'identity.totp.enable', 'success', requestId ?? null, 'identity', identityId);
    });
    return { secret, recoveryCodes };
  }

  disableTotp(identityId: string, requestId?: string | null): void {
    this.store.transaction(() => {
      this.requireLocalIdentity(identityId);
      const factor = this.store.getTotpFactor(identityId);
      if (factor) this.store.setTotpFactor({ identityId, encryptedSecret: factor.encryptedSecret, enabled: false, lastAcceptedStep: factor.lastAcceptedStep });
      this.store.replaceRecoveryCodes({ identityId, codeHashes: [] });
      this.store.revokeOtherSessions(identityId);
      this.audit(identityId, 'identity.totp.disable', 'success', requestId ?? null, 'identity', identityId);
    });
  }

  async login(input: LoginInput): Promise<LoginResult> {
    const account = input.username.trim().normalize('NFKC').toLocaleLowerCase('en-US');
    const key = `${account}\u0000${input.ipAddress}`;
    const now = this.now();
    const state = this.rates.get(key);
    if (state && state.firstFailureAt + this.rateWindowMs <= now) this.rates.delete(key);
    const current = this.rates.get(key);
    if (current && current.nextAllowedAt > now) {
      await this.sleep(Math.min(current.nextAllowedAt - now, this.maxDelayMs));
      this.audit(null, 'auth.login', 'rate-limited', input.requestId ?? null, 'identity', null, input.ipAddress);
      return { ok: false, reason: 'rate_limited' };
    }

    const identity = this.store.findIdentityByUsername(input.username);
    const credential = identity ? this.store.getPasswordCredential(identity.id) : null;
    const passwordMatches = await verifyPassword(input.password, credential?.passwordHash ?? await dummyPasswordHash.then((record) => record.hash));
    if (!identity || !identity.enabled || identity.kind !== 'local' || !credential || !passwordMatches) {
      await this.recordFailure(key, input);
      return { ok: false, reason: 'invalid_credentials' };
    }

    const factor = this.store.getTotpFactor(identity.id);
    if (factor?.enabled) {
      if (!input.totpCode && !input.recoveryCode) {
        this.audit(identity.id, 'auth.login.factor-required', 'challenge', input.requestId ?? null, 'identity', identity.id, input.ipAddress);
        return { ok: false, reason: 'factor_required', identityId: identity.id };
      }
      let accepted = false;
      if (input.totpCode) {
        const secret = decryptTotpSecret(factor.encryptedSecret, this.options.encryptionKey);
        const result = verifyTotpCode(secret, input.totpCode, now, factor.lastAcceptedStep);
        if (result.accepted && result.acceptedStep !== undefined) {
          accepted = this.store.tryUpdateTotpLastAcceptedStep(identity.id, result.acceptedStep);
        }
      } else if (input.recoveryCode) {
        const codes = this.store.listRecoveryCodeHashes(identity.id);
        for (const encoded of codes) {
          const record = decodeRecoveryHash(encoded);
          if (verifyRecoveryCode(input.recoveryCode, record) && this.store.consumeRecoveryCode(identity.id, encoded)) {
            accepted = true;
            break;
          }
        }
      }
      if (!accepted) {
        await this.recordFailure(key, input);
        return { ok: false, reason: 'invalid_credentials' };
      }
    }

    this.rates.delete(key);
    if (input.tenantId) {
      const membership = this.store.getMembership(input.tenantId, identity.id);
      const tenant = this.store.getTenant(input.tenantId);
      if (!membership?.enabled || !tenant?.enabled) {
        await this.recordFailure(key, input);
        return { ok: false, reason: 'invalid_credentials' };
      }
    }
    const sessionToken = randomBytes(32).toString('base64url');
    const session = this.store.createSession({ identityId: identity.id, token: sessionToken, tenantId: input.tenantId ?? null, idleExpiresAt: now + this.idleSessionMs, absoluteExpiresAt: now + this.absoluteSessionMs });
    this.audit(identity.id, 'auth.login', 'success', input.requestId ?? null, 'session', session.id, input.ipAddress);
    return { ok: true, identity, session, sessionToken };
  }

  validateSession(token: string): ControlSession | null {
    const session = this.store.getSessionByToken(token);
    if (!session || session.revokedAt !== null) return null;
    const now = this.now();
    if (session.idleExpiresAt <= now || session.absoluteExpiresAt <= now) {
      this.store.revokeSession(session.id);
      return null;
    }
    const identity = this.store.getIdentity(session.identityId);
    if (!identity?.enabled) return null;
    this.store.touchSession(session.id, now, Math.min(now + this.idleSessionMs, session.absoluteExpiresAt));
    return this.store.getSession(session.id);
  }

  revokeSession(token: string, requestId?: string | null): boolean {
    const session = this.store.getSessionByToken(token);
    if (!session) return false;
    const revoked = this.store.revokeSession(session.id);
    if (revoked) this.audit(session.identityId, 'auth.session.revoke', 'success', requestId ?? null, 'session', session.id);
    return revoked;
  }

  private async recordFailure(key: string, input: LoginInput): Promise<void> {
    const now = this.now();
    const existing = this.rates.get(key);
    const state: RateState = existing && existing.firstFailureAt + this.rateWindowMs > now
      ? existing
      : { failures: 0, firstFailureAt: now, nextAllowedAt: now };
    state.failures += 1;
    const delay = Math.min(this.maxDelayMs, 100 * 2 ** Math.min(state.failures - 1, 10));
    state.nextAllowedAt = now + delay;
    if (state.failures >= this.maxFailures) state.nextAllowedAt = Math.max(state.nextAllowedAt, now + this.maxDelayMs);
    this.rates.set(key, state);
    await this.sleep(delay);
    this.audit(null, 'auth.login', 'failure', input.requestId ?? null, 'identity', null, input.ipAddress);
  }

  private requireLocalIdentity(identityId: string): ControlIdentity {
    const identity = this.store.getIdentity(identityId);
    if (!identity || identity.kind !== 'local') throw new Error(`Unknown local identity: ${identityId}`);
    return identity;
  }

  private audit(actorIdentityId: string | null, action: string, outcome: string, requestId: string | null, targetType: string | null, targetId: string | null, ipAddress: string | null = null): void {
    this.store.appendAudit({ actorIdentityId, authKind: 'local', tenantId: null, action, targetType, targetId, outcome, ipAddress, requestId, metadata: {} });
  }
}

function encodeRecoveryHash(record: { salt: string; digest: string }): string {
  return `${record.salt}:${record.digest}`;
}

function decodeRecoveryHash(value: string): { salt: string; digest: string } {
  const [salt, digest] = value.split(':');
  if (!salt || !digest) throw new Error('Invalid stored recovery code hash.');
  return { salt, digest };
}
