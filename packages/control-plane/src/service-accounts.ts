import { randomBytes } from 'node:crypto';
import argon2 from 'argon2';
import { PERMISSIONS, type AuthorizationService, type Permission } from './authorization';
import type { ControlPlaneStore, ControlServiceAccount } from './store';

const TOKEN_PREFIX = 'mib_sa_';
const TOKEN_BYTES = 32;
const TOKEN_PREFIX_LENGTH = TOKEN_PREFIX.length + 8;
// 32 random bytes encode to 43 base64url characters.
const TOKEN_PATTERN = /^mib_sa_[A-Za-z0-9_-]{43}$/;

export interface CreatedServiceAccount {
  account: ControlServiceAccount;
  token: string;
}

export interface ServiceTokenCredentials {
  token: string;
  source?: 'authorization-header' | 'body' | 'query-string';
}

/**
 * What automation may be granted. Administration of people and tokens, the appliance, and
 * arbitrary actions stay with signed-in administrators.
 */
export const SERVICE_ACCOUNT_SCOPES: readonly Permission[] = [
  PERMISSIONS.readTenantData,
  PERMISSIONS.manageAgents,
  PERMISSIONS.manageRules,
  PERMISSIONS.manageTenantSettings,
  PERMISSIONS.runActions,
  // Appliance-wide, so only an appliance administrator holds it to pass on.
  PERMISSIONS.readMetrics,
];

/** Tenant-bound, one-time-display service credentials. */
export class ServiceAccountService {
  constructor(private readonly store: ControlPlaneStore, private readonly authorization: AuthorizationService, private readonly now: () => number = Date.now) {}

  async create(input: { issuerIdentityId: string; tenantId: string; name: string; scopes: readonly Permission[]; expiresAt?: number | null; requestId?: string | null }): Promise<CreatedServiceAccount> {
    this.authorization.require({ identityId: input.issuerIdentityId, tenantId: input.tenantId }, 'tenant.service-accounts.manage');
    const issuerPermissions = new Set(this.permissionsForIssuer(input.issuerIdentityId, input.tenantId));
    const scopes = [...new Set(input.scopes)];
    if (scopes.some((scope) => !issuerPermissions.has(scope))) throw new Error('Service-account scopes exceed issuer permissions.');
    if (input.expiresAt !== undefined && input.expiresAt !== null && input.expiresAt <= this.now()) throw new Error('Service-account expiry must be in the future.');
    const token = `${TOKEN_PREFIX}${randomBytes(TOKEN_BYTES).toString('base64url')}`;
    const tokenHash = await argon2.hash(token, { type: argon2.argon2id });
    const account = this.store.transaction(() => {
      const created = this.store.createServiceAccount({ tenantId: input.tenantId, name: input.name, tokenPrefix: token.slice(0, TOKEN_PREFIX_LENGTH), tokenHash, scopes, expiresAt: input.expiresAt });
      this.store.appendAudit({ actorIdentityId: input.issuerIdentityId, authKind: 'local', tenantId: input.tenantId, action: 'service-account.create', targetType: 'service-account', targetId: created.id, outcome: 'success', ipAddress: null, requestId: input.requestId ?? null, metadata: { scopes, expiresAt: input.expiresAt ?? null } });
      return created;
    });
    return { account, token };
  }

  async authenticate(credentials: ServiceTokenCredentials | string): Promise<ControlServiceAccount | null> {
    const input = typeof credentials === 'string' ? { token: credentials } : credentials;
    if (input.source === 'query-string') throw new Error('Service tokens must not be supplied in query strings.');
    if (!input.token || !TOKEN_PATTERN.test(input.token)) return null;
    const candidates = this.store.findServiceAccountsByTokenPrefix(
      input.token.slice(0, TOKEN_PREFIX_LENGTH),
    );
    for (const account of candidates) {
      if (account.revokedAt !== null || (account.expiresAt !== null && account.expiresAt <= this.now())) continue;
      if (await argon2.verify(account.tokenHash, input.token)) return account;
    }
    return null;
  }

  async authorize(credentials: ServiceTokenCredentials | string, permission: Permission): Promise<boolean> {
    const account = await this.authenticate(credentials);
    const allowed = Boolean(account && account.scopes.includes(permission) && this.store.getTenant(account.tenantId)?.enabled);
    this.store.appendAudit({
      actorIdentityId: null,
      authKind: 'service-account',
      tenantId: account?.tenantId ?? null,
      action: `service-account.authorize.${permission}`,
      targetType: 'service-account',
      targetId: account?.id ?? null,
      outcome: allowed ? 'success' : 'denied',
      ipAddress: null,
      requestId: null,
      metadata: { permission },
    });
    return allowed;
  }

  async rotate(input: { issuerIdentityId: string; accountId: string; expiresAt?: number | null; requestId?: string | null }): Promise<CreatedServiceAccount> {
    const current = this.store.getServiceAccount(input.accountId);
    if (!current) throw new Error('Unknown service account.');
    this.authorization.require({ identityId: input.issuerIdentityId, tenantId: current.tenantId }, 'tenant.service-accounts.manage');
    const created = await this.create({ issuerIdentityId: input.issuerIdentityId, tenantId: current.tenantId, name: current.name, scopes: current.scopes as Permission[], expiresAt: input.expiresAt === undefined ? current.expiresAt : input.expiresAt, requestId: input.requestId });
    this.store.revokeServiceAccount(current.id);
    this.store.appendAudit({ actorIdentityId: input.issuerIdentityId, authKind: 'local', tenantId: current.tenantId, action: 'service-account.rotate', targetType: 'service-account', targetId: current.id, outcome: 'success', ipAddress: null, requestId: input.requestId ?? null, metadata: { replacementId: created.account.id } });
    return created;
  }

  revoke(input: { issuerIdentityId: string; accountId: string; requestId?: string | null }): boolean {
    const account = this.store.getServiceAccount(input.accountId);
    if (!account) return false;
    this.authorization.require({ identityId: input.issuerIdentityId, tenantId: account.tenantId }, 'tenant.service-accounts.manage');
    const revoked = this.store.revokeServiceAccount(account.id);
    if (revoked) this.store.appendAudit({ actorIdentityId: input.issuerIdentityId, authKind: 'local', tenantId: account.tenantId, action: 'service-account.revoke', targetType: 'service-account', targetId: account.id, outcome: 'success', ipAddress: null, requestId: input.requestId ?? null, metadata: {} });
    return revoked;
  }

  private permissionsForIssuer(identityId: string, tenantId: string): readonly Permission[] {
    // An appliance administrator holds the tenant permissions without any membership.
    if (this.store.getIdentity(identityId)?.applianceAdmin)
      return SERVICE_ACCOUNT_SCOPES;
    // Memberships never carry appliance permissions.
    const membership = this.store.getMembership(tenantId, identityId);
    if (!membership?.enabled) return [];
    const held = this.authorization.permissionsForRole(membership.role);
    return SERVICE_ACCOUNT_SCOPES.filter(
      (scope) => scope !== PERMISSIONS.readMetrics && held.includes(scope),
    );
  }
}
