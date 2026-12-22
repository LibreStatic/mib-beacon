/**
 * Backup routes of the public API (appliance administrators only) and the private admin
 * socket used by the command line inside the container.
 */
import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import { chmod, rm } from 'node:fs/promises';
import path from 'node:path';

import type { ControlPlaneStore, SessionService } from '@mibbeacon/control-plane';

import { CSRF_COOKIE, SESSION_COOKIE, deriveCsrf, parseCookies, safeEqual } from '../http/csrf';
import { MaintenanceError, type MaintenanceErrorCode } from './errors';
import type { MaintenanceService } from './service';

export const BACKUPS_ROUTE = '/api/v1/admin/backups';
export const adminSocketPath = (dataDir: string) => path.join(dataDir, 'admin.sock');
const MAX_BODY_BYTES = 16 * 1024;

const STATUS: Partial<Record<MaintenanceErrorCode, number>> = {
  INVALID_INPUT: 400,
  NOT_FOUND: 404,
  CONFLICT: 409,
  NO_SPACE: 507,
};

export interface MaintenanceRouteOptions {
  readonly service: MaintenanceService;
  readonly store: ControlPlaneStore;
  readonly sessions: SessionService;
  readonly csrfKey: Uint8Array;
  readonly allowedOrigins: readonly string[];
}

export function createMaintenanceHttpHandler(options: MaintenanceRouteOptions) {
  return async (req: IncomingMessage, res: ServerResponse): Promise<boolean> => {
    if ((req.url ?? '').split('?')[0] !== BACKUPS_ROUTE) return false;
    if (req.method !== 'GET' && req.method !== 'POST') {
      send(res, 405, { error: { code: 'method_not_allowed', message: 'Use GET or POST.' } });
      return true;
    }
    const token = parseCookies(req.headers.cookie)[SESSION_COOKIE];
    const session = token ? options.sessions.validate(token) : null;
    const identity = session ? options.store.getIdentity(session.identityId) : null;
    if (!token || !session || !identity?.enabled) {
      send(res, 401, { error: { code: 'unauthorized', message: 'Authentication is required.' } });
      return true;
    }
    if (!identity.applianceAdmin) {
      send(res, 403, {
        error: { code: 'forbidden', message: 'Appliance administrator access is required.' },
      });
      return true;
    }
    if (req.method === 'POST') {
      const header = req.headers['x-csrf-token'];
      const expected = deriveCsrf(options.csrfKey, session.id, token);
      const cookie = parseCookies(req.headers.cookie)[CSRF_COOKIE];
      if (
        !options.allowedOrigins.includes(req.headers.origin ?? '') ||
        typeof header !== 'string' ||
        !cookie ||
        !safeEqual(header, expected) ||
        !safeEqual(cookie, expected)
      ) {
        send(res, 403, {
          error: { code: 'csrf_required', message: 'A valid origin and CSRF token are required.' },
        });
        return true;
      }
    }
    await respond(req, res, options.service, identity.id);
    return true;
  };
}

async function respond(
  req: IncomingMessage,
  res: ServerResponse,
  service: MaintenanceService,
  actorIdentityId: string | null,
): Promise<void> {
  try {
    if (req.method === 'GET') {
      send(res, 200, { backups: await service.listBackups(), running: service.busy });
      return;
    }
    const body = await readBody(req);
    const recipients = Array.isArray(body.recipients)
      ? body.recipients
      : typeof body.recipient === 'string'
        ? [body.recipient]
        : [];
    if (
      !recipients.every((value): value is string => typeof value === 'string') ||
      (body.tenantId !== undefined && typeof body.tenantId !== 'string') ||
      (body.keep !== undefined && !(Number.isSafeInteger(body.keep) && Number(body.keep) >= 0))
    )
      throw new MaintenanceError('INVALID_INPUT', 'The backup request is invalid.');
    const result = await service.createBackup({
      recipients,
      tenantId: body.tenantId as string | undefined,
      keep: body.keep as number | undefined,
      actorIdentityId,
    });
    // The server's directory layout is not part of the API.
    send(res, 201, { backup: { ...result, path: path.basename(result.path) } });
  } catch (error) {
    const known = error instanceof MaintenanceError;
    send(res, known ? (STATUS[error.code] ?? 500) : 500, {
      error: {
        code: known ? error.code.toLowerCase() : 'failed',
        message: known ? error.message : 'The maintenance request failed.',
      },
    });
  }
}

/** Reachable only by processes that can already read the data directory. */
export async function startAdminSocket(
  dataDir: string,
  service: MaintenanceService,
): Promise<() => Promise<void>> {
  const socketPath = adminSocketPath(dataDir);
  await rm(socketPath, { force: true });
  const server = http.createServer((req, res) => {
    if (req.url !== '/backups') return send(res, 404, { error: { message: 'Unknown command.' } });
    void respond(req, res, service, null);
  });
  server.requestTimeout = 0;
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(socketPath, resolve);
  });
  await chmod(socketPath, 0o600);
  return async () => {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await rm(socketPath, { force: true });
  };
}

function send(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  });
  res.end(JSON.stringify(body));
}

async function readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).byteLength;
    if (size > MAX_BODY_BYTES)
      throw new MaintenanceError('INVALID_INPUT', 'The request is too large.');
    chunks.push(chunk as Buffer);
  }
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown;
    if (value && typeof value === 'object' && !Array.isArray(value))
      return value as Record<string, unknown>;
  } catch {
    // Reported below.
  }
  throw new MaintenanceError('INVALID_INPUT', 'The request body must be a JSON object.');
}
