import { createHmac, timingSafeEqual } from 'node:crypto';

export const SESSION_COOKIE = 'mib_session';
export const CSRF_COOKIE = 'mib_csrf';

export function deriveCsrf(key: Uint8Array, sessionId: string, sessionToken: string): string {
  return createHmac('sha256', key)
    .update('mib-csrf\0')
    .update(sessionId)
    .update('\0')
    .update(sessionToken)
    .digest('base64url');
}

export function safeEqual(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.byteLength === b.byteLength && timingSafeEqual(a, b);
}

export function parseCookies(header: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  for (const part of (header ?? '').split(';')) {
    const separator = part.indexOf('=');
    if (separator <= 0) continue;
    result[part.slice(0, separator).trim()] = part.slice(separator + 1).trim();
  }
  return result;
}
