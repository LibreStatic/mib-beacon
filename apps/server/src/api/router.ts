/**
 * The declarative `/api/v1` router. A route states who may call it, what it accepts, and
 * whether it is replay- or revision-protected; authentication, CSRF, RBAC, validation,
 * idempotency, audit, and error shaping happen here once, for every route.
 */
import { createHash, createHmac, randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  AuthorizationError,
  ControlConflictError,
  OidcSecurityError,
  PERMISSIONS,
  type AuthorizationService,
  type ControlIdentity,
  type ControlPlaneStore,
  type ControlServiceAccount,
  type ControlSession,
  type Permission,
} from '@mibbeacon/control-plane';

import { validate, type Schema } from './schema';

export const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1_000;
export const DEFAULT_PAGE_LIMIT = 50;
export const MAX_PAGE_LIMIT = 200;
/** Bodies above the normal limit that may be held at once, across every caller. */
export const MAX_LARGE_BODY_BYTES = 96 * 1024 * 1024;

const APPLIANCE_PERMISSIONS: ReadonlySet<Permission> = new Set([
  PERMISSIONS.manageApplianceSettings,
  PERMISSIONS.manageOidcProviders,
  PERMISSIONS.manageTenants,
]);

export interface ApiActor {
  readonly authKind: 'session' | 'service-account';
  readonly account: ControlServiceAccount | null;
  readonly identity: ControlIdentity | null;
  readonly session: ControlSession | null;
  readonly token: string | null;
  readonly tenantId: string | null;
}

/** `public` needs nobody, `signed-in` any credential, `session` a browser session. */
export type Access = 'public' | 'signed-in' | 'session' | Permission;

export interface ApiContext {
  readonly actor: ApiActor | null;
  readonly params: Readonly<Record<string, string>>;
  readonly query: URLSearchParams;
  readonly body: Record<string, unknown>;
  /** The revision from `If-Match`, on routes that require it. */
  readonly ifMatch: string;
  readonly requestId: string;
  readonly ip: string;
  readonly cookies: Readonly<Record<string, string>>;
  readonly signal: AbortSignal;
  /** Throws 403 unless the caller also holds this permission on the route's tenant. */
  require(permission: Permission): void;
}

export interface ApiResult {
  readonly status?: number;
  readonly body?: unknown;
  readonly revision?: string | number;
  readonly cookies?: readonly string[];
  readonly location?: string;
  /** Stored for idempotent replay instead of `body`, when the body holds a secret. */
  readonly replayBody?: unknown;
  readonly target?: { type: string; id: string };
}

export interface ApiRoute {
  readonly method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  readonly path: string;
  readonly operationId: string;
  readonly summary: string;
  readonly tag: string;
  readonly access: Access;
  readonly body?: Schema;
  readonly query?: Readonly<Record<string, Schema>>;
  readonly response?: Schema;
  readonly status?: number;
  readonly idempotency?: 'required' | 'optional';
  readonly ifMatch?: boolean;
  readonly bodyLimitBytes?: number;
  readonly handler: (context: ApiContext) => ApiResult | Promise<ApiResult>;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export interface RouterDependencies {
  readonly store: ControlPlaneStore;
  readonly authorization: AuthorizationService;
  readonly authenticate: (req: IncomingMessage) => Promise<ApiActor | null>;
  readonly checkCsrf: (req: IncomingMessage, actor: ApiActor) => boolean;
  readonly originAllowed: (req: IncomingMessage) => boolean;
  readonly clientAddress: (req: IncomingMessage) => string;
  readonly cookies: (req: IncomingMessage) => Record<string, string>;
  readonly bodyLimitBytes: number;
  /** Server key for request fingerprints; bodies may hold passwords. */
  readonly idempotencyKey: Uint8Array;
  readonly now?: () => number;
}

export function createApiRouter(routes: readonly ApiRoute[], deps: RouterDependencies) {
  const now = deps.now ?? Date.now;
  const compiled = routes.map((route) => ({
    route,
    names: [...route.path.matchAll(/\{(\w+)\}/g)].map((match) => match[1]!),
    pattern: new RegExp(`^${route.path.replace(/\{\w+\}/g, '([A-Za-z0-9._:@-]{1,128})')}$`),
  }));
  // Claims held by requests that are still running in this process.
  const running = new Set<string>();
  let largeBodyBytes = 0;
  const fingerprintKey = createHmac('sha256', deps.idempotencyKey)
    .update('mib-idempotency\0')
    .digest();
  const keyed = (plain: string) =>
    `h1:${createHmac('sha256', fingerprintKey).update(plain).digest('hex')}`;
  deps.store.rekeyIdempotencyHashes(keyed);

  /** Returns false when no route has this path, so the caller can answer 404. */
  return async function route(req: IncomingMessage, res: ServerResponse, url: URL) {
    const samePath = compiled.filter((item) => item.pattern.test(url.pathname));
    if (samePath.length === 0) return false;
    const requestId = requestIdOf(req);
    const match = samePath.find((item) => item.route.method === req.method);
    if (!match) {
      send(res, requestId, 405, errorBody(requestId, 'method_not_allowed', 'Method not allowed.'), {
        allow: samePath.map((item) => item.route.method).join(', '),
      });
      return true;
    }
    const definition = match.route;
    const values = url.pathname.match(match.pattern)!.slice(1);
    const params = Object.fromEntries(match.names.map((name, index) => [name, values[index]!]));
    const ip = deps.clientAddress(req);
    const mutating = req.method !== 'GET';
    let actor: ApiActor | null = null;
    let claim: { scope: string; key: string } | null = null;
    let owned: string | null = null;
    let reserved = 0;
    const audit = (outcome: string, target?: ApiResult['target'], status?: number) => {
      if (!mutating || !actor) return;
      const tenantId = params.tenantId ?? actor.account?.tenantId ?? null;
      deps.store.appendAudit({
        actorIdentityId: actor.identity?.id ?? null,
        authKind: actor.account
          ? 'service-account'
          : actor.identity?.kind === 'oidc'
            ? 'oidc'
            : 'local',
        tenantId: tenantId && deps.store.getTenant(tenantId) ? tenantId : null,
        action: `api.${definition.operationId}`,
        targetType: target?.type ?? (actor.account ? 'service-account' : null),
        targetId: target?.id ?? actor.account?.id ?? null,
        outcome,
        ipAddress: ip,
        requestId,
        metadata: status ? { status } : {},
      });
    };

    try {
      if (definition.access === 'public') {
        if (mutating && !deps.originAllowed(req))
          throw new ApiError(403, 'csrf_required', 'A valid origin is required.');
        actor = await deps.authenticate(req);
      } else {
        actor = await deps.authenticate(req);
        if (!actor) throw new ApiError(401, 'unauthorized', 'Authentication is required.');
        authorize(actor, definition.access, params.tenantId);
        if (mutating && actor.authKind === 'session' && !deps.checkCsrf(req, actor))
          throw new ApiError(403, 'csrf_required', 'A valid origin and CSRF token are required.');
      }

      const query = url.searchParams;
      for (const [name, value] of query) {
        const schema = definition.query?.[name];
        if (!schema) {
          // Credentials must never travel in URLs.
          if (/token|password|secret/i.test(name))
            throw new ApiError(400, 'invalid_request', 'Credentials are not accepted in URLs.');
          if (definition.access === 'public') continue;
          throw new ApiError(400, 'invalid_request', 'Unknown query parameter.');
        }
        const typed =
          schema.type === 'integer'
            ? Number(value)
            : schema.type === 'boolean'
              ? value === 'true' || (value === 'false' ? false : value)
              : value;
        const problem = validate(schema, typed, `query.${name}`);
        if (problem) throw new ApiError(400, 'invalid_request', problem);
      }

      let body: Record<string, unknown> = {};
      if (definition.body) {
        const limit = definition.bodyLimitBytes ?? deps.bodyLimitBytes;
        const declared = Number(req.headers['content-length'] ?? limit);
        const expected = Math.min(limit, Number.isFinite(declared) ? declared : limit);
        if (expected > deps.bodyLimitBytes) {
          if (largeBodyBytes + expected > MAX_LARGE_BODY_BYTES)
            throw new ApiError(503, 'busy', 'Too many large requests are in progress.');
          reserved = expected;
          largeBodyBytes += reserved;
        }
        body = await readBody(req, limit);
        const problem = validate(definition.body, body);
        if (problem) throw new ApiError(400, 'invalid_request', problem);
      }

      let ifMatch = '';
      if (definition.ifMatch) {
        ifMatch = String(req.headers['if-match'] ?? '').replace(/^(W\/)?"(.*)"$/, '$2');
        if (!ifMatch)
          throw new ApiError(428, 'precondition_required', 'Send If-Match with the revision.');
      }

      if (definition.idempotency) {
        const key = String(req.headers['idempotency-key'] ?? '');
        if (!key && definition.idempotency === 'required')
          throw new ApiError(400, 'idempotency_key_required', 'Send an Idempotency-Key header.');
        if (key) {
          if (!/^[A-Za-z0-9._:-]{1,128}$/.test(key))
            throw new ApiError(400, 'invalid_request', 'The Idempotency-Key is malformed.');
          const scope = [
            params.tenantId ?? '-',
            actor?.account?.id ?? actor?.identity?.id ?? '-',
            `${definition.method} ${definition.path}`,
          ].join('|');
          const requestHash = keyed(
            createHash('sha256')
              .update(JSON.stringify([params, body]))
              .digest('hex'),
          );
          const earlier = deps.store.claimIdempotencyKey({
            scope,
            key,
            requestHash,
            expiresAt: now() + IDEMPOTENCY_TTL_MS,
          });
          if (earlier.state === 'mismatch')
            throw new ApiError(
              422,
              'idempotency_mismatch',
              'This Idempotency-Key was used for a different request.',
            );
          if (earlier.state === 'pending')
            throw running.has(`${scope}|${key}`)
              ? new ApiError(409, 'request_in_progress', 'The first request is still running.')
              : new ApiError(
                  409,
                  'uncertain',
                  'The outcome of the first request is unknown; check before retrying.',
                );
          if (earlier.state === 'done') {
            send(res, requestId, earlier.status, earlier.body, {
              'idempotent-replayed': 'true',
            });
            return true;
          }
          claim = { scope, key };
          owned = `${scope}|${key}`;
          running.add(owned);
        }
      }

      const abort = new AbortController();
      res.on('close', () => abort.abort());
      const result = await definition.handler({
        actor,
        params,
        query,
        body,
        ifMatch,
        requestId,
        ip,
        cookies: deps.cookies(req),
        signal: abort.signal,
        require: (permission) => authorize(actor!, permission, params.tenantId),
      });
      const status = result.status ?? definition.status ?? 200;
      if (claim)
        deps.store.completeIdempotencyKey(
          claim.scope,
          claim.key,
          status,
          result.replayBody ?? result.body,
        );
      audit('success', result.target);
      send(res, requestId, status, result.body, {
        ...(result.revision === undefined ? {} : { etag: `"${result.revision}"` }),
        ...(result.cookies?.length ? { 'set-cookie': [...result.cookies] } : {}),
        ...(result.location ? { location: result.location } : {}),
      });
    } catch (error) {
      const failure = toApiError(error);
      // An uncertain outcome keeps its claim: retrying the same key must not run it again.
      if (claim && failure.code !== 'uncertain')
        deps.store.releaseIdempotencyKey(claim.scope, claim.key);
      audit(failure.status === 403 ? 'denied' : 'failure', undefined, failure.status);
      send(
        res,
        requestId,
        failure.status,
        errorBody(requestId, failure.code, failure.message, failure.details),
      );
    } finally {
      if (owned) running.delete(owned);
      largeBodyBytes -= reserved;
    }
    return true;
  };

  function authorize(actor: ApiActor, access: Access, tenantId: string | undefined): void {
    if (access === 'public' || access === 'signed-in') return;
    const forbidden = () => new ApiError(403, 'forbidden', 'Your role does not allow this action.');
    if (access === 'session') {
      if (!actor.identity) throw forbidden();
      return;
    }
    if (APPLIANCE_PERMISSIONS.has(access)) {
      // Service accounts are tenant-bound and never administer the appliance.
      if (!actor.identity) throw forbidden();
      if (!deps.authorization.can({ identityId: actor.identity.id }, access).allowed)
        throw forbidden();
      return;
    }
    // The same answer for unknown and foreign tenants prevents enumeration.
    const hidden = () => new ApiError(404, 'not_found', 'The requested tenant does not exist.');
    if (!tenantId || !deps.store.getTenant(tenantId)?.enabled) throw hidden();
    if (actor.account) {
      if (actor.account.tenantId !== tenantId) throw hidden();
      if (!actor.account.scopes.includes(access)) throw forbidden();
      return;
    }
    const subject = { identityId: actor.identity!.id, tenantId };
    if (!deps.authorization.can(subject, PERMISSIONS.readTenantData).allowed) throw hidden();
    if (!deps.authorization.can(subject, access).allowed) throw forbidden();
  }
}

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (error instanceof ControlConflictError)
    return new ApiError(error.code === 'not_found' ? 404 : 409, error.code, error.message);
  if (error instanceof OidcSecurityError) return new ApiError(400, error.code, error.message);
  if (error instanceof AuthorizationError)
    return new ApiError(403, 'forbidden', 'Your role does not allow this action.');
  console.error(`API request failed: ${error instanceof Error ? error.message : 'unknown error'}`);
  return new ApiError(500, 'internal', 'The request failed.');
}

/** Cursor pagination over a finite result, ordered by a unique key. */
export function paginate<T>(
  items: readonly T[],
  query: URLSearchParams,
  keyOf: (item: T) => string,
): { items: T[]; nextCursor: string | null } {
  const limit = Number(query.get('limit') ?? DEFAULT_PAGE_LIMIT);
  const after = decodeCursor(query.get('cursor'));
  const ordered = [...items].sort((left, right) => compare(keyOf(left), keyOf(right)));
  const start = after === null ? ordered : ordered.filter((item) => keyOf(item) > after);
  const page = start.slice(0, limit);
  return {
    items: page,
    nextCursor: start.length > limit ? encodeCursor(keyOf(page.at(-1)!)) : null,
  };
}

const compare = (left: string, right: string) => (left < right ? -1 : left > right ? 1 : 0);
export const encodeCursor = (value: string) => Buffer.from(value, 'utf8').toString('base64url');
export function decodeCursor(cursor: string | null): string | null {
  if (!cursor) return null;
  const value = Buffer.from(cursor, 'base64url').toString('utf8');
  if (encodeCursor(value) !== cursor)
    throw new ApiError(400, 'invalid_cursor', 'The cursor is not valid.');
  return value;
}

export function requestIdOf(req: IncomingMessage): string {
  const header = req.headers['x-request-id'];
  const value = Array.isArray(header) ? header[0] : header;
  return value && /^[A-Za-z0-9._:-]{1,128}$/.test(value) ? value : randomUUID();
}

function errorBody(
  requestId: string,
  code: string,
  message: string,
  details?: Record<string, unknown>,
) {
  return { error: { code, message, requestId, ...(details ? { details } : {}) } };
}

export const API_SECURITY_HEADERS = {
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'no-referrer',
  'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
} as const;

function send(
  res: ServerResponse,
  requestId: string,
  status: number,
  body: unknown,
  headers: Record<string, string | string[]> = {},
): void {
  if (res.headersSent || res.destroyed) return;
  res.writeHead(status, {
    ...API_SECURITY_HEADERS,
    'x-request-id': requestId,
    ...(body === undefined || body === null
      ? {}
      : { 'content-type': 'application/json; charset=utf-8' }),
    ...headers,
  });
  res.end(body === undefined || body === null ? undefined : JSON.stringify(body));
}

async function readBody(req: IncomingMessage, limit: number): Promise<Record<string, unknown>> {
  if (
    !String(req.headers['content-type'] ?? '')
      .toLowerCase()
      .startsWith('application/json')
  )
    throw new ApiError(415, 'unsupported_media_type', 'Send a JSON body.');
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += Buffer.byteLength(chunk);
    if (size > limit)
      throw new ApiError(413, 'request_too_large', 'The request body is too large.');
    chunks.push(Buffer.from(chunk));
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
  } catch {
    throw new ApiError(400, 'invalid_json', 'The body is not valid JSON.');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
    throw new ApiError(400, 'invalid_json', 'The body must be a JSON object.');
  return parsed as Record<string, unknown>;
}
