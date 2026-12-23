/**
 * Replies kept for Idempotency-Key replays. They can hold values read from devices and
 * share the control database with every tenant, so each one is encrypted under a key of
 * its tenant and bounded in size.
 */
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto';

/** Larger replies are not kept: a replay reports success without repeating the body. */
export const MAX_KEPT_REPLY_BYTES = 64 * 1024;

export type StoredReply =
  { readonly $sealed: string } | { readonly $omitted: string | null } | null | undefined;

export function replyVault(serverKey: Uint8Array) {
  const keyOf = (scope: string) =>
    createHmac('sha256', serverKey)
      .update(`mib-idempotency-reply\0${scope.split('|')[0]}`)
      .digest();
  return {
    seal(scope: string, key: string, body: unknown): StoredReply {
      if (body === undefined || body === null) return body;
      const plain = Buffer.from(JSON.stringify(body), 'utf8');
      if (plain.length > MAX_KEPT_REPLY_BYTES) return omitted(body);
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', keyOf(scope), iv);
      cipher.setAAD(Buffer.from(`${scope}|${key}`));
      const data = Buffer.concat([cipher.update(plain), cipher.final()]);
      return { $sealed: Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64') };
    },
    /** `kept: false` when the body cannot be repeated. */
    open(
      scope: string,
      key: string,
      stored: unknown,
    ): { kept: true; body: unknown } | { kept: false; id: string | null } {
      if (!stored || typeof stored !== 'object') return { kept: true, body: stored };
      const value = stored as { $sealed?: string; $omitted?: string | null };
      if ('$omitted' in value) return { kept: false, id: value.$omitted ?? null };
      // Written by an earlier release; such rows expire within a day.
      if (typeof value.$sealed !== 'string') return { kept: true, body: stored };
      try {
        const bytes = Buffer.from(value.$sealed, 'base64');
        const decipher = createDecipheriv('aes-256-gcm', keyOf(scope), bytes.subarray(0, 12));
        decipher.setAAD(Buffer.from(`${scope}|${key}`));
        decipher.setAuthTag(bytes.subarray(12, 28));
        const plain = Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]);
        return { kept: true, body: JSON.parse(plain.toString('utf8')) as unknown };
      } catch {
        return { kept: false, id: null };
      }
    },
  };
}

const omitted = (body: unknown) => {
  const id = (body as { id?: unknown }).id;
  return { $omitted: typeof id === 'string' && id.length <= 128 ? id : null };
};
