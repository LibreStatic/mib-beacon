/** Accounts, tenants, memberships, tokens, sign-in providers, sessions, and audit. */
import { parseNetwork } from '@mibbeacon/transport/node';
import {
  ControlConflictError,
  PERMISSIONS,
  SERVICE_ACCOUNT_SCOPES,
  createTenantKeyEnvelope,
  validatePasswordInput,
  type AuthService,
  type ControlAuditEvent,
  type ControlIdentity,
  type ControlMembership,
  type ControlPlaneStore,
  type ControlRole,
  type ControlServiceAccount,
  type ControlSession,
  type ControlTenant,
  type OidcProviderSettings,
  type OidcService,
  type Permission,
  type ServiceAccountService,
} from '@mibbeacon/control-plane';

import {
  ApiError,
  DEFAULT_PAGE_LIMIT,
  decodeCursor,
  encodeCursor,
  paginate,
  type ApiContext,
  type ApiRoute,
} from './router';
import {
  DESTINATION_POLICY_KEY,
  readDestinationPolicy,
} from './destination-policy';
import { count, flag, list, nullable, object, oneOf, secret, text, type Schema } from './schema';
import {
  ROLES,
  auditSchema,
  identitySchema,
  memberSchema,
  oidcProviderSchema,
  oidcSettingsSchema,
  page,
  serviceAccountSchema,
  sessionSchema,
  tenantSchema,
  workerSchema,
} from './responses';

export interface AdminRouteDependencies {
  readonly store: ControlPlaneStore;
  readonly auth: AuthService;
  readonly serviceAccounts: ServiceAccountService;
  readonly oidc: OidcService;
  readonly tenantKeyMasterKey: Uint8Array;
  /** Cookies for a session this request created. */
  readonly sessionCookies: (sessionId: string, token: string) => string[];
  readonly rotateSession: (token: string) => { token: string; session: ControlSession } | null;
  readonly oidcStateCookie: (state: string | null) => string;
  readonly stopTenantWorker?: (tenantId: string) => Promise<unknown>;
  readonly readiness: () => unknown;
  /** Hands a changed network policy to the running tenant workers. */
  readonly networkPolicyChanged: () => Promise<void>;
}

export const OIDC_STATE_COOKIE = 'mib_oidc';

const networkPolicy = object({
  privateNetworks: oneOf('allow', 'restrict'),
  allowed: list(text(64), 64),
  revision: count(),
});

/** Unknown usernames one administrator may try to add before being slowed down. */
const MAX_UNKNOWN_MEMBERS = 20;
const UNKNOWN_MEMBER_WINDOW_MS = 15 * 60 * 1_000;

const paging = {
  limit: { type: 'integer', minimum: 1, maximum: 200 } as Schema,
  cursor: text(512),
};
const password = secret(256);
const none = object({});

export function publicIdentity(identity: ControlIdentity) {
  return {
    id: identity.id,
    username: identity.usernameNormalized,
    displayName: identity.displayName,
    kind: identity.kind,
    applianceAdmin: identity.applianceAdmin,
    breakGlass: identity.breakGlass,
    enabled: identity.enabled,
    revision: identity.revision,
  };
}

export function publicTenant(tenant: ControlTenant) {
  return {
    id: tenant.id,
    slug: tenant.slug,
    name: tenant.name,
    enabled: tenant.enabled,
    revision: tenant.revision,
    createdAt: tenant.createdAt,
    updatedAt: tenant.updatedAt,
  };
}

function publicAccount({ tokenHash: _tokenHash, ...account }: ControlServiceAccount) {
  return account;
}

export function adminRoutes(deps: AdminRouteDependencies): ApiRoute[] {
  const { store, auth } = deps;
  const unknownMembers = new Map<string, { count: number; since: number }>();

  const identityOf = (context: ApiContext) => context.actor!.identity!;
  const sessionOf = (context: ApiContext) => context.actor!.session!;

  const requireIdentity = (id: string) => {
    const identity = store.getIdentity(id);
    if (!identity) throw new ApiError(404, 'not_found', 'The account does not exist.');
    return identity;
  };

  const requireLocal = (identity: ControlIdentity) => {
    if (identity.kind !== 'local')
      throw new ApiError(
        409,
        'not_local',
        'This account signs in through an identity provider and has no local password.',
      );
    return identity;
  };

  const checkRevision = (current: number, ifMatch: string, representation: unknown) => {
    if (ifMatch !== String(current))
      throw new ApiError(409, 'revision_conflict', 'The resource changed; review it and retry.', {
        current: representation,
      });
  };

  const checkPassword = (value: unknown) => {
    try {
      validatePasswordInput(value as string);
    } catch (error) {
      throw new ApiError(400, 'weak_password', (error as Error).message);
    }
    return value as string;
  };

  const reauthenticate = async (context: ApiContext, value: unknown) => {
    const identity = requireLocal(identityOf(context));
    const outcome = await auth.reauthenticate(identity.id, value as string, context.ip);
    if (outcome === 'rate_limited')
      throw new ApiError(429, 'rate_limited', 'Too many attempts. Wait and try again.');
    if (outcome !== 'ok')
      throw new ApiError(403, 'invalid_password', 'The current password is not correct.');
  };

  const member = (membership: ControlMembership) => {
    const identity = store.getIdentity(membership.identityId)!;
    return {
      tenantId: membership.tenantId,
      identityId: membership.identityId,
      username: identity.usernameNormalized,
      displayName: identity.displayName,
      role: membership.role,
      enabled: membership.enabled,
      source: membership.source,
      revision: membership.revision,
    };
  };

  /** Nobody may leave a tenant that has an administrator without one. */
  const protectTenantAdmin = (
    membership: ControlMembership,
    role: ControlRole,
    enabled: boolean,
  ) => {
    if (!membership.enabled || membership.role !== 'tenant-admin') return;
    if (enabled && role === 'tenant-admin') return;
    const others = store
      .listMemberships(membership.tenantId)
      .filter(
        (item) =>
          item.identityId !== membership.identityId &&
          item.enabled &&
          item.role === 'tenant-admin' &&
          store.getIdentity(item.identityId)?.enabled,
      );
    if (others.length === 0)
      throw new ControlConflictError(
        'last_tenant_admin',
        'The tenant needs at least one enabled administrator.',
      );
  };

  const changeMembership = (
    context: ApiContext,
    patch: { role?: ControlRole; enabled?: boolean },
  ) => {
    const { tenantId, userId } = context.params as { tenantId: string; userId: string };
    return store.transaction(() => {
      const current = store.getMembership(tenantId, userId);
      if (!current) throw new ApiError(404, 'not_found', 'The member does not exist.');
      checkRevision(current.revision, context.ifMatch, member(current));
      const role = patch.role ?? current.role;
      const enabled = patch.enabled ?? current.enabled;
      protectTenantAdmin(current, role, enabled);
      const target = { type: 'identity', id: userId };
      if (role === current.role && enabled === current.enabled)
        return { body: member(current), revision: current.revision, target };
      const next = store.upsertMembership({ tenantId, identityId: userId, role, enabled });
      // Permissions are read again on every request, so the change applies at once. Only
      // sessions bound to this tenant end: a tenant's administrator has no say elsewhere.
      store.revokeTenantSessions(userId, tenantId);
      return {
        body: member(next),
        revision: next.revision,
        target,
      };
    });
  };

  const linkedAccounts = (identityId: string) =>
    store
      .listExternalIdentities(identityId)
      .map(({ id, providerId, issuer, subject }) => ({ id, providerId, issuer, subject }));

  const auditPage = (context: ApiContext, tenantId?: string) => {
    const limit = Number(context.query.get('limit') ?? DEFAULT_PAGE_LIMIT);
    const cursor = decodeCursor(context.query.get('cursor'));
    const separator = cursor?.indexOf(':') ?? -1;
    const after = cursor
      ? { createdAt: Number(cursor.slice(0, separator)), id: cursor.slice(separator + 1) }
      : undefined;
    const events = store.pageAuditEvents({ tenantId, after, limit: limit + 1 });
    const items = events.slice(0, limit);
    const last = items.at(-1);
    return {
      body: {
        items: items.map(({ metadata: _metadata, ...event }: ControlAuditEvent) => ({
          ...event,
          actor: event.actorIdentityId
            ? (store.getIdentity(event.actorIdentityId)?.usernameNormalized ?? null)
            : null,
        })),
        nextCursor:
          events.length > limit && last ? encodeCursor(`${last.createdAt}:${last.id}`) : null,
      },
    };
  };

  const publicSession = (context: ApiContext) => (session: ControlSession) => ({
    id: session.id,
    identityId: session.identityId,
    username: store.getIdentity(session.identityId)?.usernameNormalized ?? '',
    createdAt: session.createdAt,
    lastSeenAt: session.lastSeenAt,
    absoluteExpiresAt: session.absoluteExpiresAt,
    current: session.id === context.actor?.session?.id,
  });

  const accountIn = (context: ApiContext) => {
    const account = store.getServiceAccount(context.params.accountId!);
    if (!account || account.tenantId !== context.params.tenantId || account.revokedAt !== null)
      throw new ApiError(404, 'not_found', 'The service account does not exist.');
    return account;
  };

  const tokenResult = async (
    create: () => ReturnType<ServiceAccountService['create']>,
    status: number,
  ) => {
    let created;
    try {
      created = await create();
    } catch (error) {
      if (error instanceof Error && /scopes exceed|expiry must|name cannot/.test(error.message))
        throw new ApiError(400, 'invalid_request', error.message);
      throw error;
    }
    const serviceAccount = publicAccount(created.account);
    return {
      status,
      body: { serviceAccount, token: created.token },
      // The token is shown once, so a replay can only confirm that the account exists.
      replayBody: { serviceAccount, token: null },
      target: { type: 'service-account', id: created.account.id },
    };
  };

  const sanitizeSettings = (body: unknown) => body as OidcProviderSettings;
  const provider = (id: string) => {
    const view = deps.oidc.getProvider(id);
    if (!view) throw new ApiError(404, 'not_found', 'The sign-in provider does not exist.');
    return view;
  };

  const createdToken = object({
    serviceAccount: serviceAccountSchema,
    token: nullable(text()),
  });

  return [
    // ---- Own account ----------------------------------------------------------------
    {
      method: 'GET',
      path: '/api/v1/me/security',
      operationId: 'getMySecurity',
      summary: 'Second factor and linked sign-in accounts of the caller.',
      tag: 'account',
      access: 'session',
      response: object({
        totpEnabled: flag,
        recoveryCodesRemaining: count(),
        externalIdentities: list(
          object({ id: text(), providerId: text(), issuer: text(), subject: text() }),
        ),
      }),
      handler: (context) => {
        const identity = identityOf(context);
        const status = auth.totpStatus(identity.id);
        return {
          body: {
            totpEnabled: status.enabled,
            recoveryCodesRemaining: status.recoveryCodesRemaining,
            externalIdentities: linkedAccounts(identity.id),
          },
        };
      },
    },
    {
      method: 'POST',
      path: '/api/v1/me/password',
      operationId: 'changeMyPassword',
      summary: 'Change the own password; other sessions end.',
      tag: 'account',
      access: 'session',
      body: object({ currentPassword: password, newPassword: password }),
      status: 204,
      handler: async (context) => {
        const next = checkPassword(context.body.newPassword);
        await reauthenticate(context, context.body.currentPassword);
        const session = sessionOf(context);
        await auth.changePassword(identityOf(context).id, next, session.id, context.requestId);
        const rotated = deps.rotateSession(context.actor!.token!);
        return {
          cookies: rotated ? deps.sessionCookies(rotated.session.id, rotated.token) : [],
        };
      },
    },
    {
      method: 'POST',
      path: '/api/v1/me/totp',
      operationId: 'beginTotpEnrollment',
      summary: 'Prove the password and start enrolment; the factor stays off until confirmed.',
      tag: 'account',
      access: 'session',
      body: object({ currentPassword: password }),
      response: object({ secret: secret(), uri: secret(1_024) }),
      handler: async (context) => {
        // An authenticator enrolled from an open browser would lock the owner out.
        await reauthenticate(context, context.body.currentPassword);
        const identity = requireLocal(identityOf(context));
        if (auth.totpStatus(identity.id).enabled)
          throw new ApiError(409, 'conflict', 'Two-factor authentication is already enabled.');
        const { secret: value } = auth.beginTotpEnrollment(identity.id);
        return {
          body: {
            secret: value,
            uri: `otpauth://totp/MIB%20Beacon:${encodeURIComponent(identity.usernameNormalized)}?secret=${value}&issuer=MIB%20Beacon`,
          },
        };
      },
    },
    {
      method: 'POST',
      path: '/api/v1/me/totp/confirm',
      operationId: 'confirmTotpEnrollment',
      summary: 'Enable the second factor and receive the one-time recovery codes.',
      tag: 'account',
      access: 'session',
      body: object({ code: secret(16) }),
      response: object({ recoveryCodes: list(secret()) }),
      handler: (context) => {
        const identity = requireLocal(identityOf(context));
        const result = auth.confirmTotpEnrollment(
          identity.id,
          context.body.code as string,
          context.requestId,
          sessionOf(context).id,
        );
        if (!result)
          throw new ApiError(400, 'invalid_code', 'The verification code does not match.');
        const rotated = deps.rotateSession(context.actor!.token!);
        return {
          body: result,
          cookies: rotated ? deps.sessionCookies(rotated.session.id, rotated.token) : [],
        };
      },
    },
    {
      method: 'POST',
      path: '/api/v1/me/totp/disable',
      operationId: 'disableTotp',
      summary: 'Remove the second factor after proving the password.',
      tag: 'account',
      access: 'session',
      body: object({ password }),
      status: 204,
      handler: async (context) => {
        await reauthenticate(context, context.body.password);
        auth.disableTotp(identityOf(context).id, context.requestId, sessionOf(context).id);
        return {};
      },
    },
    {
      method: 'POST',
      path: '/api/v1/me/totp/recovery-codes',
      operationId: 'regenerateRecoveryCodes',
      summary: 'Replace all recovery codes.',
      tag: 'account',
      access: 'session',
      body: object({ password }),
      response: object({ recoveryCodes: list(secret()) }),
      handler: async (context) => {
        await reauthenticate(context, context.body.password);
        const result = auth.regenerateRecoveryCodes(identityOf(context).id, context.requestId);
        if (!result)
          throw new ApiError(409, 'conflict', 'Two-factor authentication is not enabled.');
        return { body: result };
      },
    },
    {
      method: 'GET',
      path: '/api/v1/me/sessions',
      operationId: 'listMySessions',
      summary: 'Active sessions of the caller.',
      tag: 'account',
      access: 'session',
      query: paging,
      response: page(sessionSchema),
      handler: (context) => ({
        body: paginate(
          store.listActiveSessions(identityOf(context).id).map(publicSession(context)),
          context.query,
          (item) => item.id,
        ),
      }),
    },
    {
      method: 'DELETE',
      path: '/api/v1/me/sessions',
      operationId: 'revokeMyOtherSessions',
      summary: 'Sign out everywhere else.',
      tag: 'account',
      access: 'session',
      status: 204,
      handler: (context) => {
        store.revokeOtherSessions(identityOf(context).id, sessionOf(context).id);
        return {};
      },
    },
    {
      method: 'DELETE',
      path: '/api/v1/me/external-identities/{linkId}',
      operationId: 'unlinkMyExternalIdentity',
      summary: 'Remove a linked identity-provider account.',
      tag: 'account',
      access: 'session',
      status: 204,
      handler: (context) => {
        const identity = requireLocal(identityOf(context));
        const linkId = context.params.linkId!;
        if (!store.unlinkExternalIdentity(identity.id, linkId))
          throw new ApiError(404, 'not_found', 'The linked account does not exist.');
        // Sessions opened through the removed link must not outlive it.
        store.revokeOtherSessions(identity.id, sessionOf(context).id);
        return { target: { type: 'external-identity', id: linkId } };
      },
    },
    {
      method: 'POST',
      path: '/api/v1/me/external-identities',
      operationId: 'linkMyExternalIdentity',
      summary: 'Start linking an identity-provider account to the signed-in local account.',
      tag: 'account',
      access: 'session',
      body: object({ providerId: text(64), password }),
      response: object({ url: text(4_096) }),
      handler: async (context) => {
        // A linked account signs in on its own, so an open browser is not enough.
        await reauthenticate(context, context.body.password);
        const identity = requireLocal(identityOf(context));
        const flow = await deps.oidc.start(context.body.providerId as string, identity.id);
        return { body: { url: flow.url }, cookies: [deps.oidcStateCookie(flow.state)] };
      },
    },

    // ---- Outbound destinations (appliance administrators) ---------------------------
    {
      method: 'GET',
      path: '/api/v1/appliance/network-policy',
      operationId: 'getNetworkPolicy',
      summary: 'Which private networks tenants may connect to.',
      tag: 'appliance',
      access: PERMISSIONS.manageApplianceSettings,
      response: networkPolicy,
      handler: () => {
        const current = readDestinationPolicy(store);
        return { body: current, revision: current.revision };
      },
    },
    {
      method: 'PUT',
      path: '/api/v1/appliance/network-policy',
      operationId: 'setNetworkPolicy',
      summary:
        'Allow private networks, or restrict them to a list. Loopback, link-local, and metadata addresses are always refused.',
      tag: 'appliance',
      access: PERMISSIONS.manageApplianceSettings,
      body: object({
        privateNetworks: oneOf('allow', 'restrict'),
        allowed: list(text(64), 64),
      }),
      response: networkPolicy,
      ifMatch: true,
      handler: async (context) => {
        const current = readDestinationPolicy(store);
        checkRevision(current.revision, context.ifMatch, current);
        const allowed = (context.body.allowed as string[]).map((value) => value.trim());
        const invalid = allowed.find((value) => !parseNetwork(value));
        if (invalid !== undefined)
          throw new ApiError(
            400,
            'invalid_request',
            `body.allowed: ${invalid} is not an IP address or CIDR block`,
          );
        const revision = store.setApplianceSetting(
          DESTINATION_POLICY_KEY,
          { privateNetworks: context.body.privateNetworks, allowed },
          current.revision,
        );
        await deps.networkPolicyChanged();
        return {
          body: readDestinationPolicy(store),
          revision,
          target: { type: 'appliance-setting', id: DESTINATION_POLICY_KEY },
        };
      },
    },

    // ---- Accounts (appliance administrators) ----------------------------------------
    {
      method: 'GET',
      path: '/api/v1/users',
      operationId: 'listUsers',
      summary: 'All accounts.',
      tag: 'users',
      access: PERMISSIONS.manageApplianceSettings,
      query: paging,
      response: page(identitySchema),
      handler: (context) => ({
        body: paginate(
          store.listIdentities().map(publicIdentity),
          context.query,
          (item) => item.username,
        ),
      }),
    },
    {
      method: 'POST',
      path: '/api/v1/users',
      operationId: 'createUser',
      summary: 'Create a local account.',
      tag: 'users',
      access: PERMISSIONS.manageApplianceSettings,
      body: object({
        username: text(128),
        displayName: text(160),
        password,
        'applianceAdmin?': flag,
      }),
      response: identitySchema,
      status: 201,
      idempotency: 'required',
      handler: async (context) => {
        const body = context.body as {
          username: string;
          displayName: string;
          password: string;
          applianceAdmin?: boolean;
        };
        checkPassword(body.password);
        const duplicate = () =>
          new ApiError(409, 'duplicate', 'An account with this username already exists.');
        if (!body.username.trim() || !body.displayName.trim())
          throw new ApiError(400, 'invalid_request', 'A username and a name are required.');
        if (store.findIdentityByUsername(body.username)) throw duplicate();
        let identity: ControlIdentity;
        try {
          identity = await auth.createLocalIdentity(body);
        } catch (error) {
          if (store.findIdentityByUsername(body.username)) throw duplicate();
          throw error;
        }
        if (body.applianceAdmin)
          identity = store.updateIdentity(identity.id, { applianceAdmin: true });
        return {
          body: publicIdentity(identity),
          revision: identity.revision,
          target: { type: 'identity', id: identity.id },
        };
      },
    },
    {
      method: 'GET',
      path: '/api/v1/users/{userId}',
      operationId: 'getUser',
      summary: 'One account.',
      tag: 'users',
      access: PERMISSIONS.manageApplianceSettings,
      response: identitySchema,
      handler: (context) => {
        const identity = requireIdentity(context.params.userId!);
        return { body: publicIdentity(identity), revision: identity.revision };
      },
    },
    {
      method: 'PATCH',
      path: '/api/v1/users/{userId}',
      operationId: 'updateUser',
      summary: 'Rename, enable, disable, or change appliance administration.',
      tag: 'users',
      access: PERMISSIONS.manageApplianceSettings,
      body: object({ 'displayName?': text(160), 'enabled?': flag, 'applianceAdmin?': flag }),
      response: identitySchema,
      ifMatch: true,
      handler: (context) => {
        const current = requireIdentity(context.params.userId!);
        checkRevision(current.revision, context.ifMatch, publicIdentity(current));
        const next = store.updateIdentity(current.id, context.body);
        return {
          body: publicIdentity(next),
          revision: next.revision,
          target: { type: 'identity', id: next.id },
        };
      },
    },
    {
      method: 'POST',
      path: '/api/v1/users/{userId}/password',
      operationId: 'resetUserPassword',
      summary: "Set another account's password; all its sessions end.",
      tag: 'users',
      access: PERMISSIONS.manageApplianceSettings,
      body: object({ password, 'removeExternalIdentities?': flag }),
      status: 204,
      handler: async (context) => {
        const identity = requireLocal(requireIdentity(context.params.userId!));
        if (identity.id === identityOf(context).id)
          throw new ApiError(409, 'conflict', 'Change your own password from your account.');
        await auth.setPassword(
          identity.id,
          checkPassword(context.body.password),
          context.requestId,
        );
        if (context.body.removeExternalIdentities)
          for (const link of store.listExternalIdentities(identity.id))
            store.unlinkExternalIdentity(identity.id, link.id);
        return { target: { type: 'identity', id: identity.id } };
      },
    },
    {
      method: 'GET',
      path: '/api/v1/users/{userId}/external-identities',
      operationId: 'listUserExternalIdentities',
      summary: 'Identity-provider accounts that can sign in as this account.',
      tag: 'users',
      access: PERMISSIONS.manageApplianceSettings,
      response: object({
        items: list(object({ id: text(), providerId: text(), issuer: text(), subject: text() })),
      }),
      handler: (context) => ({
        body: { items: linkedAccounts(requireIdentity(context.params.userId!).id) },
      }),
    },
    {
      method: 'DELETE',
      path: '/api/v1/users/{userId}/external-identities/{linkId}',
      operationId: 'unlinkUserExternalIdentity',
      summary: "Remove another account's linked identity; all its sessions end.",
      tag: 'users',
      access: PERMISSIONS.manageApplianceSettings,
      status: 204,
      handler: (context) => {
        // An account that only signs in through its provider would be left unusable.
        const identity = requireLocal(requireIdentity(context.params.userId!));
        if (!store.unlinkExternalIdentity(identity.id, context.params.linkId!))
          throw new ApiError(404, 'not_found', 'The linked account does not exist.');
        // Its own link is removed from the account screen, which keeps this session.
        store.revokeOtherSessions(
          identity.id,
          identity.id === identityOf(context).id ? sessionOf(context).id : undefined,
        );
        return { target: { type: 'identity', id: identity.id } };
      },
    },
    {
      method: 'DELETE',
      path: '/api/v1/users/{userId}/totp',
      operationId: 'resetUserTotp',
      summary: 'Remove the second factor of an account that lost its authenticator.',
      tag: 'users',
      access: PERMISSIONS.manageApplianceSettings,
      status: 204,
      handler: (context) => {
        const identity = requireLocal(requireIdentity(context.params.userId!));
        if (identity.id === identityOf(context).id)
          throw new ApiError(409, 'conflict', 'Manage your own factor from your account.');
        auth.disableTotp(identity.id, context.requestId);
        return { target: { type: 'identity', id: identity.id } };
      },
    },
    {
      method: 'POST',
      path: '/api/v1/users/{userId}/break-glass-transfer',
      operationId: 'transferBreakGlass',
      summary: 'Disable the break-glass administrator by naming its replacement.',
      tag: 'users',
      access: PERMISSIONS.manageApplianceSettings,
      body: object({ replacementUserId: text(64), confirmation: text(128) }),
      response: identitySchema,
      handler: (context) => {
        let identity: ControlIdentity;
        try {
          identity = store.disableBreakGlassIdentity({
            identityId: context.params.userId!,
            replacementIdentityId: context.body.replacementUserId as string,
            confirmation: context.body.confirmation as string,
            actorIdentityId: identityOf(context).id,
            requestId: context.requestId,
            ipAddress: context.ip,
          });
        } catch (error) {
          throw new ApiError(409, 'break_glass', (error as Error).message);
        }
        store.revokeOtherSessions(identity.id);
        return { body: publicIdentity(identity), target: { type: 'identity', id: identity.id } };
      },
    },

    // ---- Tenants --------------------------------------------------------------------
    {
      method: 'GET',
      path: '/api/v1/admin/tenants',
      operationId: 'listAllTenants',
      summary: 'Every tenant, including disabled ones.',
      tag: 'tenants',
      access: PERMISSIONS.manageTenants,
      query: paging,
      response: page(tenantSchema),
      handler: (context) => ({
        body: paginate(store.listTenants().map(publicTenant), context.query, (item) => item.slug),
      }),
    },
    {
      method: 'POST',
      path: '/api/v1/tenants',
      operationId: 'createTenant',
      summary: 'Create a tenant and its encryption key.',
      tag: 'tenants',
      access: PERMISSIONS.manageTenants,
      body: object({ slug: text(80), name: text(160) }),
      response: object({ tenant: tenantSchema }),
      status: 201,
      idempotency: 'optional',
      handler: (context) => {
        const { slug, name } = context.body as { slug: string; name: string };
        let tenant: ControlTenant;
        try {
          tenant = store.transaction(() => {
            const created = store.createTenant({ slug, name });
            const key = createTenantKeyEnvelope(created.id, deps.tenantKeyMasterKey);
            try {
              store.setTenantKeyEnvelope({
                tenantId: created.id,
                keyVersion: 1,
                encryptedKey: key.envelope,
              });
            } finally {
              key.tenantKey.fill(0);
            }
            store.appendAudit({
              actorIdentityId: identityOf(context).id,
              authKind: 'local',
              tenantId: created.id,
              action: 'tenant.create',
              targetType: 'tenant',
              targetId: created.id,
              outcome: 'success',
              ipAddress: context.ip,
              requestId: context.requestId,
              metadata: {},
            });
            return created;
          });
        } catch {
          throw new ApiError(409, 'conflict', 'The tenant could not be created with those values.');
        }
        return {
          body: { tenant: publicTenant(tenant) },
          revision: tenant.revision,
          target: { type: 'tenant', id: tenant.id },
        };
      },
    },
    {
      method: 'PATCH',
      path: '/api/v1/admin/tenants/{targetTenantId}',
      operationId: 'updateTenant',
      summary: 'Rename, disable (the soft delete), or restore a tenant.',
      tag: 'tenants',
      access: PERMISSIONS.manageTenants,
      body: object({ 'name?': text(160), 'enabled?': flag }),
      response: tenantSchema,
      ifMatch: true,
      handler: async (context) => {
        const id = context.params.targetTenantId!;
        const current = store.getTenant(id);
        if (!current) throw new ApiError(404, 'not_found', 'The requested tenant does not exist.');
        checkRevision(current.revision, context.ifMatch, publicTenant(current));
        const next = store.updateTenant(id, context.body);
        // A disabled tenant keeps no running engine.
        if (!next.enabled) await deps.stopTenantWorker?.(id).catch(() => undefined);
        return {
          body: publicTenant(next),
          revision: next.revision,
          target: { type: 'tenant', id },
        };
      },
    },

    // ---- Members --------------------------------------------------------------------
    {
      method: 'GET',
      path: '/api/v1/tenants/{tenantId}/members',
      operationId: 'listMembers',
      summary: 'Members of a tenant and their roles.',
      tag: 'members',
      access: PERMISSIONS.manageTenantMembers,
      query: paging,
      response: page(memberSchema),
      handler: (context) => ({
        body: paginate(
          store.listMemberships(context.params.tenantId).map(member),
          context.query,
          (item) => item.username,
        ),
      }),
    },
    {
      method: 'POST',
      path: '/api/v1/tenants/{tenantId}/members',
      operationId: 'addMember',
      summary: 'Give an existing account a role on this tenant.',
      tag: 'members',
      access: PERMISSIONS.manageTenantMembers,
      body: object({ username: text(256), role: oneOf(...ROLES) }),
      response: memberSchema,
      status: 201,
      idempotency: 'required',
      handler: (context) => {
        const tenantId = context.params.tenantId!;
        const { username, role } = context.body as { username: string; role: ControlRole };
        const actorId = identityOf(context).id;
        const now = Date.now();
        const previous = unknownMembers.get(actorId);
        const misses =
          previous && now - previous.since < UNKNOWN_MEMBER_WINDOW_MS
            ? previous
            : { count: 0, since: now };
        // Adding by name tells whether an account exists, so guessing is slowed down.
        if (!identityOf(context).applianceAdmin && misses.count >= MAX_UNKNOWN_MEMBERS)
          throw new ApiError(429, 'rate_limited', 'Too many attempts. Wait and try again.');
        const identity = store.findIdentityByUsername(username);
        if (!identity) {
          misses.count += 1;
          unknownMembers.set(actorId, misses);
          throw new ApiError(404, 'not_found', 'No account has this username.');
        }
        if (store.getMembership(tenantId, identity.id)?.enabled)
          throw new ApiError(409, 'duplicate', 'This account is already a member.');
        const next = store.upsertMembership({ tenantId, identityId: identity.id, role });
        return {
          body: member(next),
          revision: next.revision,
          target: { type: 'identity', id: identity.id },
        };
      },
    },
    {
      method: 'PATCH',
      path: '/api/v1/tenants/{tenantId}/members/{userId}',
      operationId: 'updateMember',
      summary: 'Change a role or enable a membership.',
      tag: 'members',
      access: PERMISSIONS.manageTenantMembers,
      body: object({ 'role?': oneOf(...ROLES), 'enabled?': flag }),
      response: memberSchema,
      ifMatch: true,
      handler: (context) => changeMembership(context, context.body),
    },
    {
      method: 'DELETE',
      path: '/api/v1/tenants/{tenantId}/members/{userId}',
      operationId: 'removeMember',
      summary: 'Disable a membership.',
      tag: 'members',
      access: PERMISSIONS.manageTenantMembers,
      response: memberSchema,
      ifMatch: true,
      handler: (context) => changeMembership(context, { enabled: false }),
    },

    // ---- Service accounts -----------------------------------------------------------
    {
      method: 'GET',
      path: '/api/v1/tenants/{tenantId}/service-accounts',
      operationId: 'listServiceAccounts',
      summary: 'Automation credentials of a tenant; never their tokens.',
      tag: 'service-accounts',
      access: PERMISSIONS.manageServiceAccounts,
      query: paging,
      response: page(serviceAccountSchema),
      handler: (context) => ({
        body: paginate(
          store.listServiceAccounts(context.params.tenantId).map(publicAccount),
          context.query,
          (item) => `${item.name}\u0000${item.id}`,
        ),
      }),
    },
    {
      method: 'POST',
      path: '/api/v1/tenants/{tenantId}/service-accounts',
      operationId: 'createServiceAccount',
      summary: 'Create a token; it is returned exactly once.',
      tag: 'service-accounts',
      access: PERMISSIONS.manageServiceAccounts,
      body: object({
        name: text(120),
        scopes: list(oneOf(...SERVICE_ACCOUNT_SCOPES), 10, 1),
        'expiresAt?': nullable(count()),
      }),
      response: createdToken,
      status: 201,
      idempotency: 'required',
      handler: (context) => {
        const body = context.body as {
          name: string;
          scopes: Permission[];
          expiresAt?: number | null;
        };
        return tokenResult(
          () =>
            deps.serviceAccounts.create({
              ...body,
              issuerIdentityId: identityOf(context).id,
              tenantId: context.params.tenantId!,
              requestId: context.requestId,
            }),
          201,
        );
      },
    },
    {
      method: 'POST',
      path: '/api/v1/tenants/{tenantId}/service-accounts/{accountId}/rotate',
      operationId: 'rotateServiceAccount',
      summary: 'Issue a new token and revoke the old one.',
      tag: 'service-accounts',
      access: PERMISSIONS.manageServiceAccounts,
      body: object({ 'expiresAt?': nullable(count()) }),
      response: createdToken,
      idempotency: 'required',
      handler: (context) => {
        const account = accountIn(context);
        return tokenResult(
          () =>
            deps.serviceAccounts.rotate({
              issuerIdentityId: identityOf(context).id,
              accountId: account.id,
              expiresAt: context.body.expiresAt as number | null | undefined,
              requestId: context.requestId,
            }),
          200,
        );
      },
    },
    {
      method: 'DELETE',
      path: '/api/v1/tenants/{tenantId}/service-accounts/{accountId}',
      operationId: 'revokeServiceAccount',
      summary: 'Revoke a token.',
      tag: 'service-accounts',
      access: PERMISSIONS.manageServiceAccounts,
      status: 204,
      handler: (context) => {
        const account = accountIn(context);
        deps.serviceAccounts.revoke({
          issuerIdentityId: identityOf(context).id,
          accountId: account.id,
          requestId: context.requestId,
        });
        return { target: { type: 'service-account', id: account.id } };
      },
    },

    // ---- Sessions and audit ---------------------------------------------------------
    {
      method: 'GET',
      path: '/api/v1/sessions',
      operationId: 'listSessions',
      summary: 'Active sessions of every account.',
      tag: 'sessions',
      access: PERMISSIONS.manageApplianceSettings,
      query: paging,
      response: page(sessionSchema),
      handler: (context) => ({
        body: paginate(
          store.listActiveSessions().map(publicSession(context)),
          context.query,
          (item) => item.id,
        ),
      }),
    },
    {
      method: 'DELETE',
      path: '/api/v1/sessions/{sessionId}',
      operationId: 'revokeSession',
      summary: 'End one session.',
      tag: 'sessions',
      access: PERMISSIONS.manageApplianceSettings,
      status: 204,
      handler: (context) => {
        if (!store.revokeSession(context.params.sessionId!))
          throw new ApiError(404, 'not_found', 'The session does not exist.');
        return { target: { type: 'session', id: context.params.sessionId! } };
      },
    },
    {
      method: 'GET',
      path: '/api/v1/audit',
      operationId: 'listAudit',
      summary: 'Appliance audit trail, newest first.',
      tag: 'audit',
      access: PERMISSIONS.manageApplianceSettings,
      query: paging,
      response: page(auditSchema),
      handler: (context) => auditPage(context),
    },
    {
      method: 'GET',
      path: '/api/v1/tenants/{tenantId}/audit',
      operationId: 'listTenantAudit',
      summary: 'Audit trail of one tenant.',
      tag: 'audit',
      access: PERMISSIONS.manageTenantMembers,
      query: paging,
      response: page(auditSchema),
      handler: (context) => auditPage(context, context.params.tenantId),
    },
    {
      method: 'GET',
      path: '/api/v1/status',
      operationId: 'getStatus',
      summary: 'Appliance readiness and tenant worker health.',
      tag: 'appliance',
      access: PERMISSIONS.manageApplianceSettings,
      response: object({ readiness: { type: 'object' }, workers: list(workerSchema) }),
      handler: () => ({
        body: { readiness: deps.readiness(), workers: store.listWorkerLifecycleStates() },
      }),
    },

    // ---- Sign-in providers ----------------------------------------------------------
    {
      method: 'GET',
      path: '/api/v1/oidc-providers',
      operationId: 'listOidcProviders',
      summary: 'Configured providers with their confirmed and draft settings.',
      tag: 'oidc',
      access: PERMISSIONS.manageOidcProviders,
      response: object({ items: list(oidcProviderSchema) }),
      handler: () => ({ body: { items: deps.oidc.listProviders() } }),
    },
    {
      method: 'POST',
      path: '/api/v1/oidc-providers',
      operationId: 'createOidcProvider',
      summary: 'Add a provider as a draft.',
      tag: 'oidc',
      access: PERMISSIONS.manageOidcProviders,
      body: object({ settings: oidcSettingsSchema, 'clientSecret?': nullable(secret(1_024)) }),
      response: oidcProviderSchema,
      status: 201,
      idempotency: 'required',
      handler: (context) => {
        const view = deps.oidc.createProvider(
          sanitizeSettings(context.body.settings),
          (context.body.clientSecret as string | null | undefined) ?? null,
        );
        return {
          body: view,
          revision: view.revision,
          target: { type: 'oidc-provider', id: view.id },
        };
      },
    },
    {
      method: 'PATCH',
      path: '/api/v1/oidc-providers/{providerId}',
      operationId: 'updateOidcProvider',
      summary: 'Stage new settings, or enable and disable the provider.',
      tag: 'oidc',
      access: PERMISSIONS.manageOidcProviders,
      body: object({
        'settings?': oidcSettingsSchema,
        'clientSecret?': nullable(secret(1_024)),
        'enabled?': flag,
      }),
      response: oidcProviderSchema,
      ifMatch: true,
      handler: (context) => {
        const id = context.params.providerId!;
        const current = provider(id);
        checkRevision(current.revision, context.ifMatch, current);
        let view = current;
        if (context.body.settings)
          view = deps.oidc.updateDraft(
            id,
            sanitizeSettings(context.body.settings),
            context.body.clientSecret as string | null | undefined,
          );
        if (typeof context.body.enabled === 'boolean')
          view = deps.oidc.setEnabled(id, context.body.enabled);
        return { body: view, revision: view.revision, target: { type: 'oidc-provider', id } };
      },
    },
    {
      method: 'POST',
      path: '/api/v1/oidc-providers/{providerId}/test',
      operationId: 'testOidcProvider',
      summary: 'Run discovery and fetch the signing keys for the pending settings.',
      tag: 'oidc',
      access: PERMISSIONS.manageOidcProviders,
      body: none,
      response: oidcProviderSchema,
      handler: async (context) => {
        const id = context.params.providerId!;
        provider(id);
        const view = await deps.oidc.testProvider(id);
        return { body: view, revision: view.revision, target: { type: 'oidc-provider', id } };
      },
    },
    {
      method: 'POST',
      path: '/api/v1/oidc-providers/{providerId}/activate',
      operationId: 'activateOidcProvider',
      summary: 'Confirm tested draft settings.',
      tag: 'oidc',
      access: PERMISSIONS.manageOidcProviders,
      body: none,
      response: oidcProviderSchema,
      ifMatch: true,
      handler: (context) => {
        const id = context.params.providerId!;
        const current = provider(id);
        checkRevision(current.revision, context.ifMatch, current);
        const view = deps.oidc.activate(id);
        return { body: view, revision: view.revision, target: { type: 'oidc-provider', id } };
      },
    },
  ];
}

export type { Schema };
