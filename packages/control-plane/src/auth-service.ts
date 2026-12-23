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
  /** Bounds simultaneous Argon2 password verifications across all callers. */
  maxConcurrentVerifications?: number;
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

interface RateBucket {
  readonly key: string;
  readonly limit: number;
  /** Delay after every failure, not only once the limit is reached. */
  readonly eager: boolean;
}

export const MAX_RATE_ENTRIES = 10_000;
const DEFAULT_MAX_CONCURRENT_VERIFICATIONS = 8;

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
  private readonly inFlight = new Map<string, number>();
  private verifications = 0;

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

  /**
   * Self-service enrolment: the factor is stored disabled until a code proves the
   * authenticator holds the secret, so a mistyped setup cannot lock the account.
   */
  beginTotpEnrollment(identityId: string): { secret: string } {
    const secret = generateTotpSecret();
    this.store.transaction(() => {
      this.requireLocalIdentity(identityId);
      if (this.store.getTotpFactor(identityId)?.enabled) throw new Error('TOTP is already enabled.');
      const encrypted = encryptTotpSecret(secret, this.options.encryptionKey, this.now());
      this.store.setTotpFactor({ identityId, encryptedSecret: encrypted.ciphertext, enabled: false, lastAcceptedStep: null });
    });
    return { secret };
  }

  /** Returns the one-time recovery codes, or null when the code does not match. */
  confirmTotpEnrollment(identityId: string, code: string, requestId?: string | null, keepSessionId?: string): { recoveryCodes: string[] } | null {
    const recoveryCodes = generateRecoveryCodes();
    return this.store.transaction(() => {
      this.requireLocalIdentity(identityId);
      const factor = this.store.getTotpFactor(identityId);
      if (!factor || factor.enabled) return null;
      const secret = decryptTotpSecret(factor.encryptedSecret, this.options.encryptionKey);
      const result = verifyTotpCode(secret, code, this.now(), null);
      if (!result.accepted || result.acceptedStep === undefined) return null;
      this.store.setTotpFactor({ identityId, encryptedSecret: factor.encryptedSecret, enabled: true, lastAcceptedStep: result.acceptedStep });
      this.store.replaceRecoveryCodes({ identityId, codeHashes: recoveryCodes.map((item) => encodeRecoveryHash(hashRecoveryCode(item))) });
      this.store.revokeOtherSessions(identityId, keepSessionId);
      this.audit(identityId, 'identity.totp.enable', 'success', requestId ?? null, 'identity', identityId);
      return { recoveryCodes };
    });
  }

  disableTotp(identityId: string, requestId?: string | null, keepSessionId?: string): void {
    this.store.transaction(() => {
      this.requireLocalIdentity(identityId);
      const factor = this.store.getTotpFactor(identityId);
      if (factor) this.store.setTotpFactor({ identityId, encryptedSecret: factor.encryptedSecret, enabled: false, lastAcceptedStep: factor.lastAcceptedStep });
      this.store.replaceRecoveryCodes({ identityId, codeHashes: [] });
      this.store.revokeOtherSessions(identityId, keepSessionId);
      this.audit(identityId, 'identity.totp.disable', 'success', requestId ?? null, 'identity', identityId);
    });
  }

  /** Replaces the recovery codes of an enabled factor; the old ones stop working. */
  regenerateRecoveryCodes(identityId: string, requestId?: string | null): { recoveryCodes: string[] } | null {
    const recoveryCodes = generateRecoveryCodes();
    return this.store.transaction(() => {
      this.requireLocalIdentity(identityId);
      if (!this.store.getTotpFactor(identityId)?.enabled) return null;
      this.store.replaceRecoveryCodes({ identityId, codeHashes: recoveryCodes.map((code) => encodeRecoveryHash(hashRecoveryCode(code))) });
      this.audit(identityId, 'identity.totp.recovery-codes', 'success', requestId ?? null, 'identity', identityId);
      return { recoveryCodes };
    });
  }

  totpStatus(identityId: string): { enabled: boolean; recoveryCodesRemaining: number } {
    return {
      enabled: this.store.getTotpFactor(identityId)?.enabled === true,
      recoveryCodesRemaining: this.store.listRecoveryCodeHashes(identityId).length,
    };
  }

  /** Proves possession of the current password before a sensitive change, with login limits. */
  async reauthenticate(identityId: string, password: string, ipAddress: string): Promise<'ok' | 'invalid_credentials' | 'rate_limited'> {
    const identity = this.requireLocalIdentity(identityId);
    const input = { username: identity.usernameNormalized, password, ipAddress };
    const buckets: readonly RateBucket[] = [
      { key: `r\u0000${identityId}`, limit: this.maxFailures, eager: true },
      { key: `i\u0000${ipAddress}`, limit: this.maxFailures * 6, eager: false },
    ];
    if (this.reserve(buckets) !== null) return 'rate_limited';
    try {
      const credential = this.store.getPasswordCredential(identityId);
      if (credential && (await verifyPassword(password, credential.passwordHash))) {
        this.rates.delete(buckets[0]!.key);
        return 'ok';
      }
      await this.recordFailure(buckets, input);
      return 'invalid_credentials';
    } finally {
      this.release(buckets);
    }
  }

  /** Self-service password change: every other session of the account ends. */
  async changePassword(identityId: string, password: string, keepSessionId: string, requestId?: string | null): Promise<void> {
    const record = await hashPassword(password);
    this.store.transaction(() => {
      this.requireLocalIdentity(identityId);
      this.store.setPasswordCredential({ identityId, passwordHash: record.hash, parameters: record.parameters });
      this.store.revokeOtherSessions(identityId, keepSessionId);
      this.audit(identityId, 'identity.password.change', 'success', requestId ?? null, 'identity', identityId);
    });
  }

  /**
   * Checks the local second factor of an account that already proved its identity another
   * way (a linked identity provider), with the same limits as a password sign-in.
   */
  async verifySecondFactor(input: {
    identityId: string;
    totpCode?: string;
    recoveryCode?: string;
    ipAddress: string;
    requestId?: string | null;
  }): Promise<'ok' | 'invalid_credentials' | 'rate_limited'> {
    const identity = this.requireLocalIdentity(input.identityId);
    const buckets: readonly RateBucket[] = [
      { key: `f\u0000${input.identityId}`, limit: this.maxFailures, eager: true },
      { key: `i\u0000${input.ipAddress}`, limit: this.maxFailures * 6, eager: false },
    ];
    if (this.reserve(buckets) !== null) return 'rate_limited';
    try {
      if (this.acceptFactor(identity.id, input)) {
        this.rates.delete(buckets[0]!.key);
        return 'ok';
      }
      await this.recordFailure(buckets, {
        username: identity.usernameNormalized,
        password: '',
        ipAddress: input.ipAddress,
        requestId: input.requestId,
      });
      return 'invalid_credentials';
    } finally {
      this.release(buckets);
    }
  }

  /** Consumes a TOTP step or a recovery code of an enabled factor. */
  private acceptFactor(
    identityId: string,
    input: { totpCode?: string; recoveryCode?: string },
  ): boolean {
    const factor = this.store.getTotpFactor(identityId);
    if (!factor?.enabled) return false;
    if (input.totpCode) {
      const secret = decryptTotpSecret(factor.encryptedSecret, this.options.encryptionKey);
      const result = verifyTotpCode(secret, input.totpCode, this.now(), factor.lastAcceptedStep);
      return (
        result.accepted &&
        result.acceptedStep !== undefined &&
        this.store.tryUpdateTotpLastAcceptedStep(identityId, result.acceptedStep)
      );
    }
    if (!input.recoveryCode) return false;
    for (const encoded of this.store.listRecoveryCodeHashes(identityId)) {
      if (
        verifyRecoveryCode(input.recoveryCode, decodeRecoveryHash(encoded)) &&
        this.store.consumeRecoveryCode(identityId, encoded)
      )
        return true;
    }
    return false;
  }

  async login(input: LoginInput): Promise<LoginResult> {
    const account = input.username.trim().normalize('NFKC').toLocaleLowerCase('en-US');
    const buckets: readonly RateBucket[] = [
      { key: `p\u0000${account}\u0000${input.ipAddress}`, limit: this.maxFailures, eager: true },
      { key: `i\u0000${input.ipAddress}`, limit: this.maxFailures * 6, eager: false },
      { key: `a\u0000${account}`, limit: this.maxFailures * 10, eager: false },
    ];
    // Admission is synchronous: concurrent attempts see each other's reservations.
    const blockedUntil = this.reserve(buckets);
    if (blockedUntil !== null) {
      await this.sleep(Math.max(0, Math.min(blockedUntil - this.now(), this.maxDelayMs)));
      this.audit(null, 'auth.login', 'rate-limited', input.requestId ?? null, 'identity', null, input.ipAddress);
      return { ok: false, reason: 'rate_limited' };
    }
    try {
      return await this.verifyLogin(input, buckets);
    } finally {
      this.release(buckets);
    }
  }

  /** Returns null when the attempt was reserved, otherwise the time it may be retried. */
  private reserve(buckets: readonly RateBucket[]): number | null {
    const now = this.now();
    if (
      this.verifications >=
      (this.options.maxConcurrentVerifications ?? DEFAULT_MAX_CONCURRENT_VERIFICATIONS)
    )
      return now;
    for (const bucket of buckets) {
      const state = this.freshState(bucket.key, now);
      if (state && state.nextAllowedAt > now) return state.nextAllowedAt;
      const allowance = Math.max(1, bucket.limit - (state?.failures ?? 0));
      if ((this.inFlight.get(bucket.key) ?? 0) >= allowance) return now;
    }
    for (const bucket of buckets)
      this.inFlight.set(bucket.key, (this.inFlight.get(bucket.key) ?? 0) + 1);
    this.verifications += 1;
    return null;
  }

  private release(buckets: readonly RateBucket[]): void {
    for (const bucket of buckets) {
      const remaining = (this.inFlight.get(bucket.key) ?? 1) - 1;
      if (remaining > 0) this.inFlight.set(bucket.key, remaining);
      else this.inFlight.delete(bucket.key);
    }
    this.verifications -= 1;
  }

  private freshState(key: string, now: number): RateState | undefined {
    const state = this.rates.get(key);
    if (state && state.firstFailureAt + this.rateWindowMs <= now) {
      this.rates.delete(key);
      return undefined;
    }
    return state;
  }

  private boundRates(now: number): void {
    if (this.rates.size < MAX_RATE_ENTRIES) return;
    for (const [key, state] of this.rates)
      if (state.firstFailureAt + this.rateWindowMs <= now) this.rates.delete(key);
    for (const key of this.rates.keys()) {
      if (this.rates.size < MAX_RATE_ENTRIES) break;
      this.rates.delete(key);
    }
  }

  private async verifyLogin(input: LoginInput, buckets: readonly RateBucket[]): Promise<LoginResult> {
    const now = this.now();
    const identity = this.store.findIdentityByUsername(input.username);
    const credential = identity ? this.store.getPasswordCredential(identity.id) : null;
    const passwordMatches = await verifyPassword(input.password, credential?.passwordHash ?? await dummyPasswordHash.then((record) => record.hash));
    if (!identity || !identity.enabled || identity.kind !== 'local' || !credential || !passwordMatches) {
      await this.recordFailure(buckets, input);
      return { ok: false, reason: 'invalid_credentials' };
    }

    const factor = this.store.getTotpFactor(identity.id);
    if (factor?.enabled) {
      if (!input.totpCode && !input.recoveryCode) {
        this.audit(identity.id, 'auth.login.factor-required', 'challenge', input.requestId ?? null, 'identity', identity.id, input.ipAddress);
        return { ok: false, reason: 'factor_required', identityId: identity.id };
      }
      if (!this.acceptFactor(identity.id, input)) {
        await this.recordFailure(buckets, input);
        return { ok: false, reason: 'invalid_credentials' };
      }
    }

    // Only the account/address pair is cleared: a valid account must not reset the address limit.
    this.rates.delete(buckets[0]!.key);
    if (input.tenantId) {
      const membership = this.store.getMembership(input.tenantId, identity.id);
      const tenant = this.store.getTenant(input.tenantId);
      if (!membership?.enabled || !tenant?.enabled) {
        await this.recordFailure(buckets, input);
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

  private async recordFailure(buckets: readonly RateBucket[], input: LoginInput): Promise<void> {
    const now = this.now();
    let responseDelay = 0;
    for (const bucket of buckets) {
      const existing = this.freshState(bucket.key, now);
      if (!existing) this.boundRates(now);
      const state: RateState = existing ?? { failures: 0, firstFailureAt: now, nextAllowedAt: now };
      state.failures += 1;
      const delay = Math.min(this.maxDelayMs, 100 * 2 ** Math.min(state.failures - 1, 10));
      if (bucket.eager) {
        responseDelay = delay;
        state.nextAllowedAt = now + delay;
      }
      if (state.failures >= bucket.limit) state.nextAllowedAt = now + this.maxDelayMs;
      this.rates.set(bucket.key, state);
    }
    await this.sleep(responseDelay);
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
