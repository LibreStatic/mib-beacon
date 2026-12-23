/** Sign-in surfaces that need no prior session, tenant switching, and version discovery. */
import {
  ControlConflictError,
  OidcSecurityError,
  rateAddress,
  type AuthService,
  type ControlPlaneStore,
  type ControlSession,
  type OidcService,
} from '@mibbeacon/control-plane';

import { ApiError, type ApiRoute } from './router';
import { count, list, object, text } from './schema';
import { OIDC_STATE_COOKIE } from './routes-admin';

/** Holds a sign-in that still needs the local second factor. */
export const OIDC_FACTOR_COOKIE = 'mib_oidc_factor';

export const API_VERSION = 'v1';
/** Client protocol versions this server accepts; a major mismatch must fail. */
export const CLIENT_VERSIONS = { minimum: '1.0', maximum: '1.0' } as const;
export const CAPABILITIES = [
  'tenants',
  'members',
  'service-accounts',
  'oidc',
  'totp',
  'audit',
  'agents',
  'mibs',
  'operations',
  'traps',
  'tools',
  'exports',
  'events',
] as const;

const MAX_OIDC_STARTS_PER_MINUTE = 30;

export interface AuthRouteDependencies {
  readonly store: ControlPlaneStore;
  readonly oidc: OidcService;
  readonly auth: AuthService;
  readonly oidcFactorCookie: (challenge: string | null) => string;
  readonly sessionCookies: (sessionId: string, token: string) => string[];
  readonly rotateSession: (token: string) => { token: string; session: ControlSession } | null;
  readonly oidcStateCookie: (state: string | null) => string;
}

export function authRoutes(deps: AuthRouteDependencies): ApiRoute[] {
  const starts = new Map<string, { count: number; since: number }>();
  const limitStarts = (address: string) => {
    const now = Date.now();
    const current = starts.get(address);
    const window = current && now - current.since < 60_000 ? current : { count: 0, since: now };
    window.count += 1;
    starts.set(address, window);
    if (starts.size > 10_000) starts.delete(starts.keys().next().value!);
    if (window.count > MAX_OIDC_STARTS_PER_MINUTE)
      throw new ApiError(429, 'rate_limited', 'Too many attempts. Wait and try again.');
  };

  return [
    {
      method: 'GET',
      path: '/api/v1/version',
      operationId: 'getVersion',
      summary: 'API version, accepted client versions, and capabilities.',
      tag: 'appliance',
      access: 'public',
      response: object({
        apiVersion: text(),
        clientVersions: object({ minimum: text(), maximum: text() }),
        capabilities: list(text()),
      }),
      handler: () => ({
        body: {
          apiVersion: API_VERSION,
          clientVersions: CLIENT_VERSIONS,
          capabilities: CAPABILITIES,
        },
      }),
    },
    {
      method: 'GET',
      path: '/api/v1/auth/oidc/providers',
      operationId: 'listSignInProviders',
      summary: 'Identity providers offered on the sign-in screen.',
      tag: 'auth',
      access: 'public',
      response: object({ items: list(object({ id: text(), name: text() })) }),
      handler: () => ({ body: { items: deps.oidc.signInOptions() } }),
    },
    {
      method: 'GET',
      path: '/api/v1/auth/oidc/start',
      operationId: 'startOidcSignIn',
      summary: 'Redirect the browser to the identity provider.',
      tag: 'auth',
      access: 'public',
      query: { providerId: text(64) },
      status: 302,
      handler: async (context) => {
        limitStarts(rateAddress(context.ip));
        try {
          const flow = await deps.oidc.start(context.query.get('providerId') ?? '');
          return { location: flow.url, cookies: [deps.oidcStateCookie(flow.state)] };
        } catch (error) {
          return { location: signInError(error) };
        }
      },
    },
    {
      method: 'GET',
      path: '/api/v1/auth/oidc/callback',
      operationId: 'completeOidcSignIn',
      summary: 'Authorization code callback.',
      tag: 'auth',
      access: 'public',
      status: 302,
      handler: async (context) => {
        const cleared = deps.oidcStateCookie(null);
        try {
          const result = await deps.oidc.complete({
            query: context.query,
            browserState: context.cookies[OIDC_STATE_COOKIE],
            sessionIdentityId: context.actor?.identity?.id ?? null,
            ipAddress: context.ip,
            requestId: context.requestId,
          });
          if ('challenge' in result)
            return {
              location: '/?second_factor=1',
              cookies: [deps.oidcFactorCookie(result.challenge), cleared],
            };
          return {
            location: result.linked ? '/?linked=1' : '/',
            cookies: [...deps.sessionCookies(result.session.id, result.token), cleared],
          };
        } catch (error) {
          deps.auth.auditAnonymous('auth.oidc', 'failure', context.requestId, context.ip);
          return { location: signInError(error), cookies: [cleared] };
        }
      },
    },
    {
      method: 'POST',
      path: '/api/v1/auth/oidc/second-factor',
      operationId: 'completeOidcSecondFactor',
      summary: 'Finish a provider sign-in with the local authenticator or a recovery code.',
      tag: 'auth',
      access: 'public',
      status: 204,
      body: object({ 'totpCode?': text(16), 'recoveryCode?': text(128) }),
      handler: async (context) => {
        const token = context.cookies[OIDC_FACTOR_COOKIE] ?? '';
        const pending = deps.oidc.factorChallenge(token);
        if (!pending)
          throw new ApiError(401, 'sign_in_expired', 'The sign-in expired; start it again.');
        const outcome = await deps.auth.verifySecondFactor({
          identityId: pending.identityId,
          totpCode: context.body.totpCode as string | undefined,
          recoveryCode: context.body.recoveryCode as string | undefined,
          ipAddress: context.ip,
          requestId: context.requestId,
        });
        if (outcome === 'rate_limited')
          throw new ApiError(429, 'rate_limited', 'Too many attempts. Wait and try again.');
        if (outcome !== 'ok') throw new ApiError(401, 'invalid_code', 'The code is not valid.');
        const result = deps.oidc.completeFactor(token, {
          ipAddress: context.ip,
          requestId: context.requestId,
        });
        return {
          cookies: [
            ...deps.sessionCookies(result.session.id, result.token),
            deps.oidcFactorCookie(null),
          ],
        };
      },
    },
    {
      method: 'POST',
      path: '/api/v1/auth/tenant',
      operationId: 'switchTenant',
      summary: 'Record a tenant switch and rotate the session.',
      tag: 'auth',
      access: 'session',
      body: object({ tenantId: text(64) }),
      response: object({ expiresAt: count() }),
      handler: (context) => {
        const identity = context.actor!.identity!;
        const tenantId = context.body.tenantId as string;
        const tenant = deps.store.getTenant(tenantId);
        const member = deps.store.getMembership(tenantId, identity.id)?.enabled;
        if (!tenant?.enabled || (!identity.applianceAdmin && !member))
          throw new ApiError(404, 'not_found', 'The requested tenant does not exist.');
        const rotated = deps.rotateSession(context.actor!.token!);
        if (!rotated) throw new ApiError(401, 'unauthorized', 'Authentication is required.');
        return {
          body: { expiresAt: rotated.session.absoluteExpiresAt },
          cookies: deps.sessionCookies(rotated.session.id, rotated.token),
          target: { type: 'tenant', id: tenantId },
        };
      },
    },
  ];
}

/** The browser returns to the app with a code the sign-in screen can explain. */
function signInError(error: unknown): string {
  const code =
    error instanceof OidcSecurityError || error instanceof ControlConflictError
      ? error.code
      : 'failed';
  if (code === 'failed')
    console.error(`OIDC sign-in failed: ${error instanceof Error ? error.message : 'unknown'}`);
  return `/?signin_error=${encodeURIComponent(code)}`;
}
