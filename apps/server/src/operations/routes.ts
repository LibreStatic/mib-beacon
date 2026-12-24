/**
 * The private admin socket used by the command line inside the container. The public API
 * serves backups through the `/api/v1` router (api/routes-backup.ts).
 */
import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import { chmod, rm } from 'node:fs/promises';
import path from 'node:path';

import { MaintenanceError, type MaintenanceErrorCode } from './errors';
import type { MaintenanceService } from './service';

export const adminSocketPath = (dataDir: string) => path.join(dataDir, 'admin.sock');
const MAX_BODY_BYTES = 16 * 1024;

export const MAINTENANCE_STATUS: Partial<Record<MaintenanceErrorCode, number>> = {
  INVALID_INPUT: 400,
  NOT_FOUND: 404,
  CONFLICT: 409,
  NO_SPACE: 507,
};

async function respond(
  req: IncomingMessage,
  res: ServerResponse,
  service: MaintenanceService,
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
      actorIdentityId: null,
    });
    // The server's directory layout is not part of the API.
    send(res, 201, { backup: { ...result, path: path.basename(result.path) } });
  } catch (error) {
    const known = error instanceof MaintenanceError;
    send(res, known ? (MAINTENANCE_STATUS[error.code] ?? 500) : 500, {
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
    void respond(req, res, service);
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
