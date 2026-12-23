import { randomBytes } from 'node:crypto';
import type { ControlPlaneStore, ControlSession } from './store';

export const DEFAULT_IDLE_SESSION_MS = 12 * 60 * 60 * 1_000;
export const DEFAULT_ABSOLUTE_SESSION_MS = 7 * 24 * 60 * 60 * 1_000;

export interface SessionServiceOptions {
  now?: () => number;
  idleSessionMs?: number;
  absoluteSessionMs?: number;
}

export interface CreateSessionInput {
  identityId: string;
  tenantId?: string | null;
}

export interface SessionCredentials {
  token: string;
  session: ControlSession;
}

export interface ValidateSessionOptions {
  tenantId?: string | null;
  touch?: boolean;
}

/** Issues and validates opaque, hash-only control-plane sessions. */
export class SessionService {
  private readonly now: () => number;
  private readonly idleSessionMs: number;
  private readonly absoluteSessionMs: number;

  constructor(private readonly store: ControlPlaneStore, options: SessionServiceOptions = {}) {
    this.now = options.now ?? Date.now;
    this.idleSessionMs = options.idleSessionMs ?? DEFAULT_IDLE_SESSION_MS;
    this.absoluteSessionMs = options.absoluteSessionMs ?? DEFAULT_ABSOLUTE_SESSION_MS;
    if (!Number.isSafeInteger(this.idleSessionMs) || this.idleSessionMs <= 0) throw new Error('Idle session lifetime must be a positive safe integer.');
    if (!Number.isSafeInteger(this.absoluteSessionMs) || this.absoluteSessionMs <= 0) throw new Error('Absolute session lifetime must be a positive safe integer.');
  }

  create(input: CreateSessionInput): SessionCredentials {
    return this.issue(input);
  }

  /** `notAfter` keeps the absolute limit of the session being replaced. */
  private issue(input: CreateSessionInput, notAfter = Number.MAX_SAFE_INTEGER): SessionCredentials {
    const identity = this.store.getIdentity(input.identityId);
    if (!identity?.enabled) throw new Error(`Unknown or disabled identity: ${input.identityId}`);
    if (input.tenantId !== undefined && input.tenantId !== null) {
      const tenant = this.store.getTenant(input.tenantId);
      const membership = this.store.getMembership(input.tenantId, input.identityId);
      if (!tenant?.enabled || !membership?.enabled) throw new Error('Session tenant is not enabled for this identity.');
    }
    const now = this.now();
    const token = randomBytes(32).toString('base64url');
    const absoluteExpiresAt = Math.min(now + this.absoluteSessionMs, notAfter);
    const session = this.store.createSession({
      identityId: input.identityId,
      tenantId: input.tenantId ?? null,
      token,
      idleExpiresAt: Math.min(now + this.idleSessionMs, absoluteExpiresAt),
      absoluteExpiresAt,
    });
    return { token, session };
  }

  validate(token: string, options: ValidateSessionOptions = {}): ControlSession | null {
    const session = this.store.getSessionByToken(token);
    if (!session || session.revokedAt !== null) return null;
    if (options.tenantId !== undefined && session.tenantId !== options.tenantId) return null;

    const now = this.now();
    if (session.idleExpiresAt <= now || session.absoluteExpiresAt <= now) {
      this.store.revokeSession(session.id);
      return null;
    }
    const identity = this.store.getIdentity(session.identityId);
    if (!identity?.enabled) return null;
    if (session.tenantId !== null) {
      const tenant = this.store.getTenant(session.tenantId);
      const membership = this.store.getMembership(session.tenantId, session.identityId);
      if (!tenant?.enabled || !membership?.enabled) return null;
    }
    if (options.touch !== false) {
      this.store.touchSession(session.id, now, Math.min(now + this.idleSessionMs, session.absoluteExpiresAt));
      return this.store.getSession(session.id);
    }
    return session;
  }

  rotate(token: string, input: { tenantId?: string | null } = {}): SessionCredentials | null {
    return this.store.transaction(() => {
      const current = this.validate(token, { touch: false });
      if (!current) return null;
      const tenantId = input.tenantId === undefined ? current.tenantId : input.tenantId;
      if (input.tenantId !== undefined && input.tenantId !== null && current.tenantId !== input.tenantId) {
        const membership = this.store.getMembership(input.tenantId, current.identityId);
        const tenant = this.store.getTenant(input.tenantId);
        if (!tenant?.enabled || !membership?.enabled) return null;
      }
      this.store.revokeSession(current.id);
      return this.issue({ identityId: current.identityId, tenantId }, current.absoluteExpiresAt);
    });
  }

  revoke(token: string): boolean {
    const session = this.store.getSessionByToken(token);
    return session ? this.store.revokeSession(session.id) : false;
  }

  revokeAll(identityId: string, keepSessionId?: string): number {
    return this.store.revokeOtherSessions(identityId, keepSessionId);
  }

  createSession(input: CreateSessionInput): SessionCredentials { return this.create(input); }
  validateSession(token: string, options?: ValidateSessionOptions): ControlSession | null { return this.validate(token, options); }
  rotateSession(token: string, input?: { tenantId?: string | null }): SessionCredentials | null { return this.rotate(token, input); }
  revokeSession(token: string): boolean { return this.revoke(token); }
  revokeAllSessions(identityId: string, keepSessionId?: string): number { return this.revokeAll(identityId, keepSessionId); }
}
