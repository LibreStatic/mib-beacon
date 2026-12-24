import { createHash, randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type {
  AuthService,
  AuthorizationService,
  ControlIdentity,
  ControlPlaneStore,
  ControlServiceAccount,
  ControlSession,
  ServiceAccountService,
  SessionService,
} from '@mibbeacon/control-plane';
import { OidcService, PERMISSIONS, hostAddress, rateAddress } from '@mibbeacon/control-plane';
import {
  buildApplianceReadiness,
  renderApplianceMetrics,
  type ReadinessInputs,
} from './operations/health';
import type { TenantEngineGateway } from './api/engine-gateway';
import { buildOpenApiDocument } from './api/openapi';
import { OperationRegistry } from './api/operations';
import type { MaintenanceService } from './operations/service';
import { OIDC_FACTOR_COOKIE } from './api/routes-auth';
import { ApiError, createApiRouter } from './api/router';
import { apiRoutes } from './api/routes';
import { OIDC_STATE_COOKIE, publicIdentity, publicTenant } from './api/routes-admin';
import { TenantEventHub } from './events/tenant-events';
import { CSRF_COOKIE, SESSION_COOKIE, deriveCsrf, safeEqual } from './http/csrf';

const MAX_BEARER_FAILURES = 20;
/** For a whole IPv6 /64, which a LAN shares. */
const MAX_BEARER_NETWORK_FAILURES = 400;
const BEARER_FAILURE_WINDOW_MS = 15 * 60 * 1_000;
const MAX_TRACKED_ADDRESSES = 10_000;
/** Argon2 verifications one address may run at once; more wait their turn. */
const BEARER_CONCURRENCY = 4;
const MAX_BEARER_WAITING = 200;
const MAX_VERIFIED_TOKENS = 1_000;
const DEFAULT_BODY_LIMIT = 32 * 1024;
const AUTH_SECURITY_HEADERS = {
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
} as const;

export interface ControlPlaneHttpOptions {
  auth: AuthService;
  authorization: AuthorizationService;
  store: ControlPlaneStore;
  tenantKeyMasterKey: Uint8Array;
  sessions: SessionService;
  serviceAccounts: ServiceAccountService;
  csrfKey: Uint8Array;
  allowedOrigins?: readonly string[];
  allowedReferers?: readonly string[];
  secureCookies?: boolean;
  sameSite?: 'Strict' | 'Lax' | 'None';
  cookiePath?: string;
  bodyLimitBytes?: number;
  metricsEnabled?: boolean;
  /** Take the client address from the trusted TLS proxy's X-Forwarded-For header. */
  trustProxyHeaders?: boolean;
  /** True while the one-time first-run setup is open. */
  bootstrapRequired?: () => boolean;
  /** Extra readiness inputs that only the running server knows. */
  readinessInputs?: () => ReadinessInputs;
  /** Optional authenticated bridge to the isolated tenant worker runtime. */
  tenantEngine?: TenantEngineHttpAdapter;
  /** Curated engine resources and events; without it they answer 503. */
  engineGateway?: TenantEngineGateway;
  eventHub?: TenantEventHub;
  oidc?: OidcService;
  stopTenantWorker?: (tenantId: string) => Promise<unknown>;
  /** Backup service; without it the backup routes answer 503. */
  maintenance?: MaintenanceService;
}

export interface TenantEngineHttpAdapter {
  start(tenantId: string): Promise<unknown>;
  call(
    auth: { applianceAdmin?: boolean; tenantIds?: readonly string[] },
    tenantId: string,
    method: 'health.get' | 'mibs.list',
    args?: readonly unknown[],
  ): Promise<unknown>;
}

export function createControlPlaneHttpHandler(options: ControlPlaneHttpOptions) {
  if (options.csrfKey.byteLength < 32) throw new Error('CSRF key must be at least 32 bytes.');
  if (options.tenantKeyMasterKey.byteLength !== 32)
    throw new Error('Tenant key master key must be exactly 32 bytes.');
  const bodyLimit = options.bodyLimitBytes ?? DEFAULT_BODY_LIMIT;
  const bearerFailures = new Map<string, { count: number; since: number }>();
  const bearerQueues = new Map<string, { active: number; waiting: (() => void)[] }>();
  // Digests of tokens that already verified, so bad neighbours cannot lock them out.
  const verifiedTokens = new Map<string, string>();
  const readiness = () => buildApplianceReadiness(options.store, options.readinessInputs?.());
  const cookieAttributes = `Path=${options.cookiePath ?? '/'}; SameSite=${options.sameSite ?? 'Lax'}${options.secureCookies === false ? '' : '; Secure'}`;

  const gateway = options.engineGateway ?? unavailableGateway();
  const eventHub = options.eventHub ?? new TenantEventHub(gateway);
  const oidc =
    options.oidc ??
    new OidcService(options.store, {
      encryptionKey: options.tenantKeyMasterKey,
      sessions: options.sessions,
    });
  const sessionCookies = (sessionId: string, token: string) => [
    `${SESSION_COOKIE}=${token}; HttpOnly; ${cookieAttributes}`,
    `${CSRF_COOKIE}=${deriveCsrf(options.csrfKey, sessionId, token)}; ${cookieAttributes}`,
  ];
  const routes = apiRoutes({
    store: options.store,
    auth: options.auth,
    serviceAccounts: options.serviceAccounts,
    oidc,
    gateway,
    operations: new OperationRegistry(gateway, eventHub, options.store),
    tenantKeyMasterKey: options.tenantKeyMasterKey,
    sessionCookies,
    rotateSession: (token) => options.sessions.rotate(token),
    // Sent only by the sign-in page of this origin, so it can be Strict.
    oidcFactorCookie: (challenge) =>
      `${OIDC_FACTOR_COOKIE}=${challenge ?? ''}; HttpOnly; Path=/api/v1/auth/oidc; SameSite=Strict; Max-Age=${challenge ? 300 : 0}${options.secureCookies === false ? '' : '; Secure'}`,
    // Lax regardless of the session cookie: the callback is a cross-site navigation.
    networkPolicyChanged: async () => {
      // A worker that cannot take it now is told before its next call, which fails closed.
      await Promise.allSettled(
        options.store
          .listTenants()
          .filter((tenant) => gateway.generation(tenant.id) !== null)
          .map((tenant) => gateway.call(tenant.id, 'system.info', [], { sideEffect: false })),
      );
    },
    oidcStateCookie: (state) =>
      `${OIDC_STATE_COOKIE}=${state ?? ''}; HttpOnly; Path=/api/v1/auth/oidc; SameSite=Lax; Max-Age=${state ? 600 : 0}${options.secureCookies === false ? '' : '; Secure'}`,
    stopTenantWorker: options.stopTenantWorker,
    readiness,
    maintenance: options.maintenance,
  });
  const openApiDocument = buildOpenApiDocument(routes);
  const router = createApiRouter(routes, {
    store: options.store,
    authorization: options.authorization,
    authenticate,
    checkCsrf: (req, actor) =>
      validateRequestIntegrity(req, actor.session!.id, actor.token!, cookies(req)[CSRF_COOKIE]),
    originAllowed,
    clientAddress,
    cookies,
    bodyLimitBytes: bodyLimit,
    idempotencyKey: options.csrfKey,
  });

  /** Authenticates an event-stream handshake and returns a cheap revocation check. */
  async function authorizeEvents(
    req: IncomingMessage,
    tenantId: string,
  ): Promise<(() => boolean) | null> {
    const actor = await authenticate(req);
    if (!actor || !canReadTenant(actor, tenantId) || !options.store.getTenant(tenantId)?.enabled)
      return null;
    if (actor.account) {
      const id = actor.account.id;
      return () => {
        const account = options.store.getServiceAccount(id);
        return Boolean(
          account &&
          account.revokedAt === null &&
          (account.expiresAt === null || account.expiresAt > Date.now()) &&
          options.store.getTenant(tenantId)?.enabled,
        );
      };
    }
    // Cookies are sent cross-site, so a browser must also prove origin and CSRF.
    const csrf = String(req.headers['sec-websocket-protocol'] ?? '')
      .split(',')
      .map((value) => value.trim())
      .find((value) => value.startsWith('mibbeacon.csrf.'))
      ?.slice('mibbeacon.csrf.'.length);
    const origin = req.headers.origin;
    const expected = deriveCsrf(options.csrfKey, actor.session!.id, actor.token!);
    if (!origin || !(options.allowedOrigins ?? []).includes(origin)) return null;
    if (!csrf || !safeEqual(csrf, expected)) return null;
    const token = actor.token!;
    return () => {
      const session = options.sessions.validate(token, { touch: false });
      const identity = session && options.store.getIdentity(session.identityId);
      return Boolean(
        identity &&
        options.authorization.can({ identityId: identity.id, tenantId }, PERMISSIONS.readTenantData)
          .allowed,
      );
    };
  }

  function originAllowed(req: IncomingMessage): boolean {
    const origin = req.headers.origin;
    const referer = req.headers.referer;
    return Boolean(
      (origin && (options.allowedOrigins ?? []).includes(origin)) ||
      (referer && (options.allowedReferers ?? []).includes(referer)),
    );
  }

  return Object.assign(handleControlPlaneHttp, { authorizeEvents, clientAddress });

  async function handleControlPlaneHttp(
    req: IncomingMessage,
    res: ServerResponse,
  ): Promise<boolean> {
    try {
      return await dispatch(req, res);
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      sendApiError(req, res, error.status, error.code, error.message);
      return true;
    }
  }

  async function dispatch(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
    let url: URL;
    try {
      url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
    } catch {
      sendJson(res, 400, { error: 'invalid_request' });
      return true;
    }
    if (
      (url.pathname === '/health/live' || url.pathname === '/api/v1/health') &&
      req.method === 'GET'
    ) {
      sendJson(res, 200, { apiVersion: 'v1', status: 'ok' });
      return true;
    }
    if (url.pathname === '/api/v1/health/ready' && req.method === 'GET') {
      await handleReadiness(req, res);
      return true;
    }
    if (url.pathname === '/api/v1/openapi.json' && req.method === 'GET') {
      await handleOpenApi(req, res);
      return true;
    }
    if (url.pathname === '/metrics' && req.method === 'GET') {
      await handleMetrics(req, res);
      return true;
    }
    if (url.pathname === '/api/v1/setup' && req.method === 'GET') {
      sendJson(res, 200, { bootstrapRequired: options.bootstrapRequired?.() === true });
      return true;
    }
    if (url.pathname === '/api/v1/auth/login' && req.method === 'POST') {
      await handleLogin(req, res);
      return true;
    }
    if (url.pathname === '/api/v1/auth/session' && req.method === 'GET') {
      await handleSession(req, res);
      return true;
    }
    if (url.pathname === '/api/v1/auth/logout' && req.method === 'POST') {
      await handleLogout(req, res);
      return true;
    }
    if (url.pathname === '/api/v1/me' && req.method === 'GET') {
      await handleMe(req, res);
      return true;
    }
    if (url.pathname === '/api/v1/tenants' && req.method === 'GET') {
      await handleTenantList(req, res);
      return true;
    }
    const tenantEngineMatch = url.pathname.match(
      /^\/api\/v1\/tenants\/([0-9a-f-]+)\/engine\/(health|mibs)$/i,
    );
    if (tenantEngineMatch && req.method === 'GET') {
      await handleTenantEngine(req, res, tenantEngineMatch[1]!, tenantEngineMatch[2]!);
      return true;
    }
    const tenantMatch = url.pathname.match(/^\/api\/v1\/tenants\/([0-9a-f-]+)$/i);
    if (tenantMatch && req.method === 'GET') {
      await handleTenant(req, res, tenantMatch[1]!);
      return true;
    }
    if (url.pathname.startsWith('/api/v1/')) {
      if (await router(req, res, url)) return true;
      sendApiError(req, res, 404, 'not_found', 'The requested API route does not exist.');
      return true;
    }
    return false;
  }

  async function handleMe(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const actor = await authenticate(req);
    if (!actor) return sendApiError(req, res, 401, 'unauthorized', 'Authentication is required.');
    sendJson(res, 200, {
      authKind: actor.authKind,
      identity: actor.identity ? publicIdentity(actor.identity) : undefined,
      tenantId: actor.tenantId,
      tenants: visibleTenants(actor).map((tenant) => ({
        ...publicTenant(tenant),
        role: actor.account
          ? undefined
          : actor.identity?.applianceAdmin
            ? 'appliance-admin'
            : options.store.getMembership(tenant.id, actor.identity!.id)?.role,
      })),
      expiresAt: actor.session?.absoluteExpiresAt,
    });
  }

  async function handleOpenApi(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const actor = await authenticate(req);
    if (!actor) return sendApiError(req, res, 401, 'unauthorized', 'Authentication is required.');
    sendJson(res, 200, openApiDocument, 'application/vnd.oai.openapi+json');
  }

  async function handleReadiness(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const actor = await authenticate(req);
    if (!actor?.identity?.applianceAdmin) {
      return sendApiError(
        req,
        res,
        actor ? 403 : 401,
        actor ? 'forbidden' : 'unauthorized',
        actor ? 'Appliance administrator access is required.' : 'Authentication is required.',
      );
    }
    sendJson(res, 200, readiness());
  }

  async function handleMetrics(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (options.metricsEnabled !== true)
      return sendApiError(req, res, 404, 'not_found', 'Metrics are disabled.');
    const actor = await authenticate(req);
    // Prometheus signs in with a service-account token that holds only the metrics scope.
    const allowed =
      actor?.identity?.applianceAdmin ||
      actor?.account?.scopes.includes(PERMISSIONS.readMetrics) === true;
    if (!allowed) {
      return sendApiError(
        req,
        res,
        actor ? 403 : 401,
        actor ? 'forbidden' : 'unauthorized',
        actor
          ? 'Appliance administrator access or the metrics scope is required.'
          : 'Authentication is required.',
      );
    }
    sendText(
      res,
      200,
      renderApplianceMetrics(readiness()),
      'text/plain; version=0.0.4; charset=utf-8',
    );
  }

  async function handleTenantList(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const actor = await authenticate(req);
    if (!actor) return sendApiError(req, res, 401, 'unauthorized', 'Authentication is required.');
    sendJson(res, 200, { items: visibleTenants(actor).map(publicTenant), nextCursor: null });
  }

  async function handleTenant(
    req: IncomingMessage,
    res: ServerResponse,
    tenantId: string,
  ): Promise<void> {
    const actor = await authenticate(req);
    if (!actor || !isTenantId(tenantId) || !canReadTenant(actor, tenantId)) {
      return sendApiError(req, res, 404, 'not_found', 'The requested tenant does not exist.');
    }
    const tenant = options.store.getTenant(tenantId);
    if (!tenant)
      return sendApiError(req, res, 404, 'not_found', 'The requested tenant does not exist.');
    sendJson(res, 200, {
      tenant: publicTenant(tenant),
      worker: options.store.getWorkerLifecycleState(tenantId),
    });
  }

  async function handleTenantEngine(
    req: IncomingMessage,
    res: ServerResponse,
    tenantId: string,
    resource: string,
  ): Promise<void> {
    const actor = await authenticate(req);
    if (!actor || !isTenantId(tenantId) || !canReadTenant(actor, tenantId)) {
      return sendApiError(req, res, 404, 'not_found', 'The requested tenant does not exist.');
    }
    const tenantEngine = options.tenantEngine;
    if (!tenantEngine) {
      return sendApiError(
        req,
        res,
        503,
        'worker_runtime_unavailable',
        'The tenant worker runtime is not configured on this appliance.',
      );
    }
    const method = resource === 'health' ? 'health.get' : 'mibs.list';
    try {
      const worker = await tenantEngine.start(tenantId);
      const result = await tenantEngine.call(actorEngineAuth(actor, tenantId), tenantId, method);
      sendJson(res, 200, { tenantId, worker, result });
    } catch {
      sendApiError(
        req,
        res,
        503,
        'worker_unavailable',
        'The tenant worker is not currently available.',
      );
    }
  }

  async function authenticate(req: IncomingMessage): Promise<RequestActor | null> {
    const authorization = req.headers.authorization;
    if (authorization?.startsWith('Bearer ')) {
      const account = await bearerAccount(req);
      if (!account || !options.store.getTenant(account.tenantId)?.enabled) return null;
      return {
        authKind: 'service-account',
        account,
        identity: null,
        session: null,
        token: null,
        tenantId: account.tenantId,
      };
    }
    const token = cookies(req)[SESSION_COOKIE];
    if (!token) return null;
    const session = options.sessions.validate(token);
    if (!session) return null;
    const identity = options.store.getIdentity(session.identityId);
    if (!identity) return null;
    return {
      authKind: 'session',
      account: null,
      identity,
      session,
      token,
      tenantId: session.tenantId,
    };
  }

  function visibleTenants(actor: RequestActor) {
    if (actor.account) {
      const tenant = options.store.getTenant(actor.account.tenantId);
      return tenant ? [tenant] : [];
    }
    if (actor.identity?.applianceAdmin)
      return options.store.listTenants().filter((tenant) => tenant.enabled);
    return options.store
      .listMemberships()
      .filter((membership) => membership.identityId === actor.identity?.id && membership.enabled)
      .map((membership) => options.store.getTenant(membership.tenantId))
      .filter((tenant): tenant is NonNullable<typeof tenant> => Boolean(tenant?.enabled));
  }

  function canReadTenant(actor: RequestActor, tenantId: string): boolean {
    if (actor.account)
      return (
        actor.account.tenantId === tenantId &&
        actor.account.scopes.includes(PERMISSIONS.readTenantData)
      );
    return Boolean(
      actor.identity &&
      options.authorization.can(
        { identityId: actor.identity.id, tenantId, authKind: 'local' },
        PERMISSIONS.readTenantData,
      ).allowed,
    );
  }

  function actorEngineAuth(
    actor: RequestActor,
    tenantId: string,
  ): { applianceAdmin?: boolean; tenantIds?: readonly string[] } {
    return actor.identity?.applianceAdmin ? { applianceAdmin: true } : { tenantIds: [tenantId] };
  }

  async function handleLogin(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const body = await readJson(req, res);
    if (!body) return;
    const username = stringValue(body.username);
    const password = stringValue(body.password);
    if (!username || !password)
      return sendApiError(req, res, 400, 'invalid_request', 'Username and password are required.');
    const result = await options.auth.login({
      username,
      password,
      totpCode: stringValue(body.totpCode),
      recoveryCode: stringValue(body.recoveryCode),
      tenantId: stringValue(body.tenantId) ?? null,
      ipAddress: clientAddress(req),
      requestId: requestId(req),
    });
    if (!result.ok)
      return sendApiError(
        req,
        res,
        result.reason === 'rate_limited' ? 429 : 401,
        result.reason,
        result.reason === 'factor_required'
          ? 'A second factor is required.'
          : result.reason === 'rate_limited'
            ? 'Too many attempts. Wait and try again.'
            : 'The sign-in was rejected.',
      );
    const csrf = deriveCsrf(options.csrfKey, result.session.id, result.sessionToken);
    setCookie(res, `${SESSION_COOKIE}=${result.sessionToken}; HttpOnly; ${cookieAttributes}`);
    setCookie(res, `${CSRF_COOKIE}=${csrf}; ${cookieAttributes}`);
    sendJson(res, 200, {
      identity: publicIdentity(result.identity),
      tenantId: result.session.tenantId,
      expiresAt: result.session.absoluteExpiresAt,
    });
  }

  async function handleSession(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (req.headers.authorization?.startsWith('Bearer ')) {
      const bearer = await bearerAccount(req);
      if (!bearer) return sendJson(res, 401, { error: 'unauthorized' });
      return sendJson(res, 200, { authKind: 'service-account', tenantId: bearer.tenantId });
    }
    const token = cookies(req)[SESSION_COOKIE];
    if (!token) return sendJson(res, 401, { error: 'unauthorized' });
    const session = options.sessions.validate(token);
    if (!session) return sendJson(res, 401, { error: 'unauthorized' });
    const identity = options.store.getIdentity(session.identityId);
    sendJson(res, 200, {
      authKind: 'session',
      identity: identity ? publicIdentity(identity) : undefined,
      tenantId: session.tenantId,
      expiresAt: session.absoluteExpiresAt,
    });
  }

  async function handleLogout(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (req.headers.authorization?.startsWith('Bearer ')) {
      if (!(await bearerAccount(req))) return sendJson(res, 401, { error: 'unauthorized' });
      return clearCookies(res, cookieAttributes);
    }
    const token = cookies(req)[SESSION_COOKIE];
    const session = token ? options.sessions.validate(token, { touch: false }) : null;
    if (!session || !validateRequestIntegrity(req, session.id, token!, cookies(req)[CSRF_COOKIE]))
      return sendJson(res, 403, { error: 'forbidden' });
    options.sessions.revoke(token!);
    const identity = options.store.getIdentity(session.identityId);
    options.store.appendAudit({
      actorIdentityId: session.identityId,
      authKind: identity?.kind === 'oidc' ? 'oidc' : 'local',
      tenantId: session.tenantId,
      action: 'auth.logout',
      targetType: 'session',
      targetId: session.id,
      outcome: 'success',
      ipAddress: clientAddress(req),
      requestId: requestId(req),
      metadata: {},
    });
    clearCookies(res, cookieAttributes);
  }

  async function bearerAccount(req: IncomingMessage) {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) return null;
    const token = header.slice(7);
    const digest = createHash('sha256').update(token).digest('base64url');
    const cached = cachedAccount(digest);
    if (cached) return cached;
    // Unauthenticated callers can force an Argon2 verification, so failures are bounded.
    const address = rateAddress(clientAddress(req));
    let queue = bearerQueues.get(address);
    if (!queue) bearerQueues.set(address, (queue = { active: 0, waiting: [] }));
    const limited = () =>
      new ApiError(429, 'rate_limited', 'Too many rejected tokens. Wait and try again.');
    if (queue.active < BEARER_CONCURRENCY) queue.active += 1;
    else if (queue.waiting.length >= MAX_BEARER_WAITING) throw limited();
    else await new Promise<void>((resolve) => queue.waiting.push(resolve));
    try {
      // Checked when the turn comes, so a parallel burst cannot pass the limit together.
      const host = hostAddress(clientAddress(req));
      if (
        recentFailures(host).count >= MAX_BEARER_FAILURES ||
        (address !== host && recentFailures(address).count >= MAX_BEARER_NETWORK_FAILURES)
      )
        throw limited();
      const account =
        cachedAccount(digest) ??
        (await options.serviceAccounts.authenticate({ token, source: 'authorization-header' }));
      if (account) {
        verifiedTokens.set(digest, account.id);
        if (verifiedTokens.size > MAX_VERIFIED_TOKENS)
          verifiedTokens.delete(verifiedTokens.keys().next().value!);
        return account;
      }
      for (const key of new Set([host, address])) {
        const failures = recentFailures(key);
        failures.count += 1;
        bearerFailures.set(key, failures);
        if (bearerFailures.size > MAX_TRACKED_ADDRESSES)
          bearerFailures.delete(bearerFailures.keys().next().value!);
      }
      options.auth.auditAnonymous('auth.bearer', 'failure', requestId(req), clientAddress(req));
      return null;
    } finally {
      const next = queue.waiting.shift();
      if (next) next();
      else if (--queue.active === 0) bearerQueues.delete(address);
    }
  }

  function recentFailures(address: string): { count: number; since: number } {
    const now = Date.now();
    const previous = bearerFailures.get(address);
    return previous && now - previous.since < BEARER_FAILURE_WINDOW_MS
      ? previous
      : { count: 0, since: now };
  }

  function cachedAccount(digest: string): ControlServiceAccount | null {
    const id = verifiedTokens.get(digest);
    const account = id ? options.store.getServiceAccount(id) : null;
    return account &&
      account.revokedAt === null &&
      (account.expiresAt === null || account.expiresAt > Date.now())
      ? account
      : null;
  }

  function clientAddress(req: IncomingMessage): string {
    if (options.trustProxyHeaders) {
      // Only the entry appended by the trusted proxy (the last one) is believable.
      const header = req.headers['x-forwarded-for'];
      const forwarded = (Array.isArray(header) ? header.join(',') : header)
        ?.split(',')
        .at(-1)
        ?.trim();
      if (forwarded) return forwarded;
    }
    return req.socket.remoteAddress ?? 'unknown';
  }

  function validateRequestIntegrity(
    req: IncomingMessage,
    sessionId: string,
    sessionToken: string,
    csrfCookie: string | undefined,
  ): boolean {
    const origin = req.headers.origin;
    const referer = req.headers.referer;
    const originAllowed = origin ? (options.allowedOrigins ?? []).includes(origin) : false;
    const refererAllowed = referer ? (options.allowedReferers ?? []).includes(referer) : false;
    if (!originAllowed && !refererAllowed) return false;
    const csrfHeader = req.headers['x-csrf-token'];
    if (!csrfCookie || typeof csrfHeader !== 'string') return false;
    const expected = deriveCsrf(options.csrfKey, sessionId, sessionToken);
    return safeEqual(csrfCookie, expected) && safeEqual(csrfHeader, expected);
  }

  async function readJson(
    req: IncomingMessage,
    res: ServerResponse,
  ): Promise<Record<string, unknown> | null> {
    if (
      !String(req.headers['content-type'] ?? '')
        .toLowerCase()
        .startsWith('application/json')
    ) {
      sendJson(res, 415, { error: 'unsupported_media_type' });
      return null;
    }
    let size = 0;
    const chunks: Buffer[] = [];
    for await (const chunk of req) {
      size += Buffer.byteLength(chunk);
      if (size > bodyLimit) {
        sendJson(res, 413, { error: 'request_too_large' });
        req.destroy();
        return null;
      }
      chunks.push(Buffer.from(chunk));
    }
    try {
      const parsed: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        sendJson(res, 400, { error: 'invalid_json' });
        return null;
      }
      return parsed as Record<string, unknown>;
    } catch {
      sendJson(res, 400, { error: 'invalid_json' });
      return null;
    }
  }
}

function stringValue(value: unknown): string | undefined {
  return typeof value === 'string' && value.length <= 512 ? value : undefined;
}
function unavailableGateway(): TenantEngineGateway {
  const fail = () =>
    Promise.reject(
      new ApiError(
        503,
        'worker_runtime_unavailable',
        'The tenant worker runtime is not configured on this appliance.',
      ),
    );
  return { call: fail, subscribe: fail, generation: () => null };
}

function isTenantId(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
function requestId(req: IncomingMessage): string {
  const candidate = req.headers['x-request-id'];
  const value = Array.isArray(candidate) ? candidate[0] : candidate;
  return value && /^[A-Za-z0-9._:-]{1,128}$/.test(value) ? value : randomUUID();
}
function sendApiError(
  req: IncomingMessage,
  res: ServerResponse,
  status: number,
  code: string,
  message: string,
): void {
  sendJson(res, status, { error: { code, message, requestId: requestId(req) } });
}
function cookies(req: IncomingMessage): Record<string, string> {
  const result: Record<string, string> = {};
  for (const part of String(req.headers.cookie ?? '').split(';')) {
    const separator = part.indexOf('=');
    if (separator <= 0) continue;
    try {
      const key = decodeURIComponent(part.slice(0, separator).trim());
      const value = decodeURIComponent(part.slice(separator + 1).trim());
      if (key && value) result[key] = value;
    } catch {
      /* Ignore malformed cookies and fail closed below. */
    }
  }
  return result;
}
function setCookie(res: ServerResponse, value: string): void {
  res.setHeader('Set-Cookie', [
    ...(Array.isArray(res.getHeader('Set-Cookie'))
      ? (res.getHeader('Set-Cookie') as string[])
      : res.getHeader('Set-Cookie')
        ? [String(res.getHeader('Set-Cookie'))]
        : []),
    value,
  ]);
}
function clearCookies(res: ServerResponse, cookieAttributes: string): void {
  res.setHeader('Set-Cookie', [
    `${SESSION_COOKIE}=; Max-Age=0; HttpOnly; ${cookieAttributes}`,
    `${CSRF_COOKIE}=; Max-Age=0; ${cookieAttributes}`,
  ]);
  res.writeHead(204, AUTH_SECURITY_HEADERS).end();
}
function sendJson(
  res: ServerResponse,
  status: number,
  body: unknown,
  contentType = 'application/json; charset=utf-8',
): void {
  res
    .writeHead(status, {
      'content-type': contentType,
      ...AUTH_SECURITY_HEADERS,
    })
    .end(JSON.stringify(body));
}
function sendText(res: ServerResponse, status: number, body: string, contentType: string): void {
  res.writeHead(status, { 'content-type': contentType, ...AUTH_SECURITY_HEADERS }).end(body);
}
interface RequestActor {
  readonly authKind: 'session' | 'service-account';
  readonly account: ControlServiceAccount | null;
  readonly identity: ControlIdentity | null;
  readonly session: ControlSession | null;
  readonly token: string | null;
  readonly tenantId: string | null;
}
