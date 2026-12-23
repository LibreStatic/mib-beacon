import type { ControlAuthKind, ControlIdentity, ControlPlaneStore, ControlRole } from './store';

export const PERMISSIONS = {
  manageApplianceSettings: 'appliance.settings.manage',
  manageOidcProviders: 'appliance.oidc.manage',
  manageTenants: 'appliance.tenants.manage',
  manageTenantMembers: 'tenant.members.manage',
  manageServiceAccounts: 'tenant.service-accounts.manage',
  manageAgents: 'tenant.agents.manage',
  manageRules: 'tenant.rules.manage',
  manageTenantSettings: 'tenant.settings.manage',
  runActions: 'tenant.actions.run',
  runArbitraryActions: 'tenant.actions.arbitrary',
  readTenantData: 'tenant.data.read',
  readMetrics: 'appliance.metrics.read',
} as const;

export type Permission = typeof PERMISSIONS[keyof typeof PERMISSIONS];

const appliancePermissions: readonly Permission[] = Object.values(PERMISSIONS);
const tenantAdminPermissions: readonly Permission[] = [
  PERMISSIONS.manageTenantMembers, PERMISSIONS.manageServiceAccounts, PERMISSIONS.manageAgents,
  PERMISSIONS.manageRules, PERMISSIONS.manageTenantSettings, PERMISSIONS.runActions, PERMISSIONS.readTenantData,
];
const operatorPermissions: readonly Permission[] = [
  PERMISSIONS.manageAgents, PERMISSIONS.manageRules, PERMISSIONS.manageTenantSettings,
  PERMISSIONS.runActions, PERMISSIONS.readTenantData,
];
const viewerPermissions: readonly Permission[] = [PERMISSIONS.readTenantData];
const tenantScopedPermissions = new Set<Permission>([
  PERMISSIONS.manageTenantMembers, PERMISSIONS.manageServiceAccounts, PERMISSIONS.manageAgents,
  PERMISSIONS.manageRules, PERMISSIONS.manageTenantSettings, PERMISSIONS.runActions,
  PERMISSIONS.runArbitraryActions, PERMISSIONS.readTenantData,
]);

export const ROLE_PERMISSIONS: Readonly<Record<ControlRole, readonly Permission[]>> = {
  'appliance-admin': appliancePermissions,
  'tenant-admin': tenantAdminPermissions,
  operator: operatorPermissions,
  viewer: viewerPermissions,
};

export interface AuthorizationSubject {
  identityId: string;
  tenantId?: string | null;
  authKind?: ControlAuthKind;
  serviceAccountId?: string | null;
  scopes?: readonly string[];
}

export interface AuthorizationDecision {
  allowed: boolean;
  reason: 'allowed' | 'unknown-identity' | 'disabled-identity' | 'missing-tenant-context' | 'unknown-tenant' | 'disabled-tenant' | 'missing-membership' | 'disabled-membership' | 'unknown-role' | 'missing-scope' | 'denied';
  permission: Permission;
  identity: ControlIdentity | null;
  role: ControlRole | null;
}

/** Central, deny-by-default permission model shared by routes and non-HTTP callers. */
export class AuthorizationService {
  constructor(private readonly store: ControlPlaneStore) {}

  permissionsForRole(role: ControlRole): readonly Permission[] {
    return ROLE_PERMISSIONS[role] ?? [];
  }

  can(subject: AuthorizationSubject, permission: Permission): AuthorizationDecision {
    const identity = this.store.getIdentity(subject.identityId);
    if (!identity) return this.decision(false, 'unknown-identity', permission, null, null);
    if (!identity.enabled) return this.decision(false, 'disabled-identity', permission, identity, null);
    if (!Object.values(PERMISSIONS).includes(permission)) return this.decision(false, 'denied', permission, identity, null);
    if (identity.applianceAdmin && !tenantScopedPermissions.has(permission)) {
      if (subject.scopes && !subject.scopes.includes(permission)) return this.decision(false, 'missing-scope', permission, identity, 'appliance-admin');
      return this.decision(true, 'allowed', permission, identity, 'appliance-admin');
    }
    if (!subject.tenantId) return this.decision(false, 'missing-tenant-context', permission, identity, identity.applianceAdmin ? 'appliance-admin' : null);
    const tenant = this.store.getTenant(subject.tenantId);
    if (!tenant) return this.decision(false, 'unknown-tenant', permission, identity, null);
    if (!tenant.enabled) return this.decision(false, 'disabled-tenant', permission, identity, null);
    if (identity.applianceAdmin) {
      if (subject.scopes && !subject.scopes.includes(permission)) return this.decision(false, 'missing-scope', permission, identity, 'appliance-admin');
      return this.decision(true, 'allowed', permission, identity, 'appliance-admin');
    }
    const membership = this.store.getMembership(subject.tenantId, identity.id);
    if (!membership) return this.decision(false, 'missing-membership', permission, identity, null);
    if (!membership.enabled) return this.decision(false, 'disabled-membership', permission, identity, membership.role);
    const rolePermissions = this.permissionsForRole(membership.role);
    if (!rolePermissions.includes(permission)) return this.decision(false, 'denied', permission, identity, membership.role);
    if (subject.scopes && !subject.scopes.includes(permission)) return this.decision(false, 'missing-scope', permission, identity, membership.role);
    return this.decision(true, 'allowed', permission, identity, membership.role);
  }

  require(subject: AuthorizationSubject, permission: Permission): void {
    const decision = this.can(subject, permission);
    if (!decision.allowed) throw new AuthorizationError(decision);
  }

  audit(subject: AuthorizationSubject, permission: Permission, outcome: 'allowed' | 'denied', metadata: Record<string, unknown> = {}): void {
    this.store.appendAudit({
      actorIdentityId: subject.identityId,
      authKind: subject.authKind ?? 'local',
      tenantId: subject.tenantId ?? null,
      action: `authorization.${permission}`,
      targetType: subject.serviceAccountId ? 'service-account' : null,
      targetId: subject.serviceAccountId ?? null,
      outcome,
      ipAddress: null,
      requestId: null,
      metadata,
    });
  }

  private decision(allowed: boolean, reason: AuthorizationDecision['reason'], permission: Permission, identity: ControlIdentity | null, role: ControlRole | null): AuthorizationDecision {
    return { allowed, reason, permission, identity, role };
  }
}

export class AuthorizationError extends Error {
  constructor(readonly decision: AuthorizationDecision) {
    super(`Permission denied: ${decision.permission} (${decision.reason})`);
    this.name = 'AuthorizationError';
  }
}
