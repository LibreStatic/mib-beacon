/**
 * Request bodies. Memory is charged for bytes that have arrived, never for a declared
 * length, and per account and tenant, so one caller cannot hold what others need.
 */
import type { IncomingMessage } from 'node:http';

import { ApiError } from './router';

const MIB = 1024 * 1024;
/** Bytes of bodies above the normal limit that may be held at once. */
export const LARGE_BODY_LIMITS = {
  totalBytes: 96 * MIB,
  tenantBytes: 48 * MIB,
  accountBytes: 32 * MIB,
} as const;
export const BODY_IDLE_TIMEOUT_MS = 15_000;
export const BODY_TIMEOUT_MS = 120_000;

export interface BodyLease {
  release(): void;
}

export class BodyBudget {
  private readonly held = new Map<string, number>();

  constructor(
    private readonly limits: { [K in keyof typeof LARGE_BODY_LIMITS]: number } = LARGE_BODY_LIMITS,
  ) {}

  lease(account: string, tenantId: string): BodyLease & { add(bytes: number): boolean } {
    const slots = [
      ['*', this.limits.totalBytes],
      [`t:${tenantId}`, this.limits.tenantBytes],
      [`a:${account}`, this.limits.accountBytes],
    ] as const;
    let taken = 0;
    const change = (bytes: number) => {
      for (const [key] of slots) {
        const next = (this.held.get(key) ?? 0) + bytes;
        if (next > 0) this.held.set(key, next);
        else this.held.delete(key);
      }
      taken += bytes;
    };
    return {
      add: (bytes) => {
        if (slots.some(([key, limit]) => (this.held.get(key) ?? 0) + bytes > limit)) return false;
        change(bytes);
        return true;
      },
      release: () => change(-taken),
    };
  }
}

/** Reads one JSON object, within a size limit, an idle deadline, and a total deadline. */
export async function readBody(
  req: IncomingMessage,
  options: {
    limit: number;
    /** Bytes up to this size are not charged to the shared budget. */
    freeBytes: number;
    lease: { add(bytes: number): boolean };
    idleTimeoutMs: number;
    timeoutMs: number;
  },
): Promise<Record<string, unknown>> {
  if (
    !String(req.headers['content-type'] ?? '')
      .toLowerCase()
      .startsWith('application/json')
  )
    throw new ApiError(415, 'unsupported_media_type', 'Send a JSON body.');
  const chunks: Buffer[] = [];
  let size = 0;
  await new Promise<void>((resolve, reject) => {
    const slow = () => finish(new ApiError(408, 'request_timeout', 'The body arrived too slowly.'));
    const idle = setTimeout(slow, options.idleTimeoutMs);
    const total = setTimeout(slow, options.timeoutMs);
    const onData = (chunk: Buffer) => {
      idle.refresh();
      const before = size;
      size += chunk.length;
      if (size > options.limit)
        return finish(new ApiError(413, 'request_too_large', 'The request body is too large.'));
      const charged =
        size <= options.freeBytes ? 0 : size - (before <= options.freeBytes ? 0 : before);
      if (charged && !options.lease.add(charged))
        return finish(new ApiError(503, 'busy', 'Too many large requests are in progress.'));
      chunks.push(chunk);
    };
    const onEnd = () => finish();
    const onAbort = () => finish(new ApiError(400, 'invalid_request', 'The request was aborted.'));
    function finish(error?: ApiError) {
      clearTimeout(idle);
      clearTimeout(total);
      req.off('data', onData).off('end', onEnd).off('error', onAbort).off('aborted', onAbort);
      if (!error) return resolve();
      chunks.length = 0;
      // What is still on the way is discarded, so the answer can be delivered.
      req.resume();
      reject(error);
    }
    req.on('data', onData).on('end', onEnd).on('error', onAbort).on('aborted', onAbort);
  });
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
