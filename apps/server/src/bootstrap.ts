import { randomBytes } from 'node:crypto';
import { chmod, mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type http from 'node:http';
import {
  hashOpaqueToken,
  hashPassword,
  type ControlIdentity,
  type ControlPlaneStore,
} from '@mibbeacon/control-plane';

export const BOOTSTRAP_TOKEN_BYTES = 32;
export const BOOTSTRAP_TTL_MS = 30 * 60 * 1_000;
export const BOOTSTRAP_ROUTE = '/setup/bootstrap';
const MAX_BOOTSTRAP_BODY_BYTES = 16 * 1024;

export interface BootstrapServiceOptions {
  tokenFilePath: string;
  now?: () => number;
}

export interface BootstrapStart {
  enabled: boolean;
  tokenFilePath: string;
  expiresAt: number | null;
  reason?: 'explicit_mode_required' | 'already_configured' | 'token_file_unavailable';
}

export type BootstrapConsumeResult =
  | { ok: true; identity: ControlIdentity }
  | { ok: false; reason: 'invalid_or_expired' | 'already_configured' };

interface BootstrapFile {
  token: string;
  expiresAt: number;
}

/** Operator-facing explanation of why the setup route is closed. */
export function describeBootstrapStart(start: BootstrapStart): string {
  switch (start.reason) {
    case 'explicit_mode_required':
      return 'Bootstrap is off. Set MIB_BEACON_BOOTSTRAP=1 to create the first administrator.';
    case 'already_configured':
      return 'Bootstrap is closed: an identity already exists.';
    case 'token_file_unavailable':
      return `Bootstrap is unavailable: an earlier token is still active but ${start.tokenFilePath} is missing. Restore that file, or restart after the token expires (at most 30 minutes).`;
    default:
      return 'Bootstrap is open.';
  }
}

/**
 * Local-only first-run bootstrap. The token is never returned from the HTTP
 * handler; operators read it from the root-readable file and submit it in a
 * POST body over the local setup channel.
 */
export class BootstrapService {
  private readonly now: () => number;

  constructor(
    private readonly store: ControlPlaneStore,
    private readonly options: BootstrapServiceOptions,
  ) {
    this.now = options.now ?? Date.now;
  }

  async start(explicitMode: boolean): Promise<BootstrapStart> {
    if (!explicitMode) {
      return {
        enabled: false,
        tokenFilePath: this.options.tokenFilePath,
        expiresAt: null,
        reason: 'explicit_mode_required',
      };
    }
    if (this.store.count('identities') > 0) {
      return {
        enabled: false,
        tokenFilePath: this.options.tokenFilePath,
        expiresAt: null,
        reason: 'already_configured',
      };
    }

    const existing = await this.readTokenFile();
    if (existing && existing.expiresAt > this.now()) {
      return {
        enabled: true,
        tokenFilePath: this.options.tokenFilePath,
        expiresAt: existing.expiresAt,
      };
    }
    if (existing) await unlink(this.options.tokenFilePath).catch(() => undefined);

    const token = randomBytes(BOOTSTRAP_TOKEN_BYTES).toString('base64url');
    const expiresAt = this.now() + BOOTSTRAP_TTL_MS;
    await mkdir(path.dirname(this.options.tokenFilePath), { recursive: true, mode: 0o700 });
    await writeFile(this.options.tokenFilePath, `${JSON.stringify({ token, expiresAt })}\n`, {
      encoding: 'utf8',
      flag: 'wx',
      mode: 0o600,
    });
    await chmod(this.options.tokenFilePath, 0o600);
    try {
      const inserted = this.store.createBootstrapToken({
        tokenHash: hashOpaqueToken(token),
        expiresAt,
      });
      if (!inserted) {
        await unlink(this.options.tokenFilePath).catch(() => undefined);
        return {
          enabled: false,
          tokenFilePath: this.options.tokenFilePath,
          expiresAt: null,
          reason:
            this.store.count('identities') > 0 ? 'already_configured' : 'token_file_unavailable',
        };
      }
    } catch (error) {
      await unlink(this.options.tokenFilePath).catch(() => undefined);
      throw error;
    }
    return { enabled: true, tokenFilePath: this.options.tokenFilePath, expiresAt };
  }

  async consume(input: {
    token: string;
    username: string;
    displayName: string;
    password: string;
  }): Promise<BootstrapConsumeResult> {
    const record = await hashPassword(input.password);
    const identity = this.store.consumeBootstrapTokenAndCreateLocalAdmin({
      tokenHash: hashOpaqueToken(input.token),
      username: input.username,
      displayName: input.displayName,
      passwordHash: record.hash,
      passwordParameters: record.parameters,
    });
    if (!identity) {
      return {
        ok: false,
        reason: this.store.count('identities') > 0 ? 'already_configured' : 'invalid_or_expired',
      };
    }
    await unlink(this.options.tokenFilePath).catch(() => undefined);
    return { ok: true, identity };
  }

  private async readTokenFile(): Promise<BootstrapFile | null> {
    try {
      const raw = JSON.parse(
        await readFile(this.options.tokenFilePath, 'utf8'),
      ) as Partial<BootstrapFile>;
      if (typeof raw.token !== 'string' || typeof raw.expiresAt !== 'number') return null;
      return raw as BootstrapFile;
    } catch (error: unknown) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw error;
    }
  }
}

export function createBootstrapRequestHandler(
  service: BootstrapService,
  isEnabled: () => boolean,
  disable: () => void,
): (req: http.IncomingMessage, res: http.ServerResponse) => Promise<boolean> {
  return async (req, res) => {
    if ((req.url ?? '').split('?')[0] !== BOOTSTRAP_ROUTE) return false;
    res.setHeader('cache-control', 'no-store');
    res.setHeader('content-type', 'application/json; charset=utf-8');
    if (!isEnabled()) {
      // Never fall through to the web page: a setup script would read 200 as success.
      res.writeHead(410).end(JSON.stringify({ error: 'bootstrap_closed' }));
      return true;
    }
    if (req.method !== 'POST') {
      res.writeHead(405, { allow: 'POST' }).end(JSON.stringify({ error: 'method not allowed' }));
      return true;
    }
    try {
      const body = await readJsonBody(req);
      if (!isBootstrapBody(body)) {
        res.writeHead(400).end(JSON.stringify({ error: 'invalid bootstrap request' }));
        return true;
      }
      const result = await service.consume(body);
      if (!result.ok) {
        res
          .writeHead(result.reason === 'already_configured' ? 410 : 401)
          .end(JSON.stringify({ error: result.reason }));
        return true;
      }
      disable();
      res.writeHead(201).end(JSON.stringify({ ok: true, identityId: result.identity.id }));
      return true;
    } catch (error) {
      const message =
        error instanceof Error && /Password|Identity|display name|username/.test(error.message)
          ? error.message
          : 'invalid bootstrap request';
      res.writeHead(400).end(JSON.stringify({ error: message }));
      return true;
    }
  };
}

async function readJsonBody(req: http.IncomingMessage): Promise<unknown> {
  const length = Number(req.headers['content-length'] ?? 0);
  if (Number.isFinite(length) && length > MAX_BOOTSTRAP_BODY_BYTES)
    throw new Error('Bootstrap request is too large.');
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.byteLength;
    if (size > MAX_BOOTSTRAP_BODY_BYTES) throw new Error('Bootstrap request is too large.');
    chunks.push(buffer);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new Error('Invalid JSON.');
  }
}

function isBootstrapBody(
  value: unknown,
): value is { token: string; username: string; displayName: string; password: string } {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const body = value as Record<string, unknown>;
  const token = typeof body.token === 'string' ? body.token : undefined;
  const username = typeof body.username === 'string' ? body.username : undefined;
  const displayName = typeof body.displayName === 'string' ? body.displayName : undefined;
  const password = typeof body.password === 'string' ? body.password : undefined;
  return (
    token !== undefined &&
    username !== undefined &&
    displayName !== undefined &&
    password !== undefined &&
    token.length > 0 &&
    username.length > 0 &&
    displayName.length > 0
  );
}
