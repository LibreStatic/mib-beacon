import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { hashOpaqueToken } from './store';

export const TOTP_PERIOD_SECONDS = 30;
export const TOTP_DIGITS = 6;
export const TOTP_WINDOW = 1;

export interface EncryptedTotpSecret {
  ciphertext: string;
  createdAt: number;
}

export interface TotpVerification {
  accepted: boolean;
  acceptedStep?: number;
}

export function generateTotpSecret(): string {
  return base32Encode(randomBytes(20));
}

export function encryptTotpSecret(secret: string, key: Uint8Array, now = Date.now()): EncryptedTotpSecret {
  assertKey(key);
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    ciphertext: `v1:${base64(iv)}:${base64(tag)}:${base64(ciphertext)}`,
    createdAt: now,
  };
}

export function decryptTotpSecret(encrypted: string, key: Uint8Array): string {
  assertKey(key);
  const [version, ivValue, tagValue, cipherValue] = encrypted.split(':');
  if (version !== 'v1' || !ivValue || !tagValue || !cipherValue) throw new Error('Invalid encrypted TOTP secret.');
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(ivValue, 'base64'));
    decipher.setAuthTag(Buffer.from(tagValue, 'base64'));
    return Buffer.concat([decipher.update(Buffer.from(cipherValue, 'base64')), decipher.final()]).toString('utf8');
  } catch {
    throw new Error('Could not decrypt TOTP secret.');
  }
}

export function totpCode(secret: string, timestampMs = Date.now(), offset = 0): string {
  const step = Math.floor(timestampMs / 1_000 / TOTP_PERIOD_SECONDS) + offset;
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const digest = createHmac('sha1', base32Decode(secret)).update(counter).digest();
  const index = digest[digest.length - 1]! & 0x0f;
  const binary = ((digest[index]! & 0x7f) << 24)
    | ((digest[index + 1]! & 0xff) << 16)
    | ((digest[index + 2]! & 0xff) << 8)
    | (digest[index + 3]! & 0xff);
  return String(binary % 10 ** TOTP_DIGITS).padStart(TOTP_DIGITS, '0');
}

export function verifyTotpCode(
  secret: string,
  supplied: string,
  timestampMs = Date.now(),
  lastAcceptedStep: number | null = null,
): TotpVerification {
  if (!/^\d{6}$/.test(supplied)) return { accepted: false };
  const currentStep = Math.floor(timestampMs / 1_000 / TOTP_PERIOD_SECONDS);
  for (let offset = -TOTP_WINDOW; offset <= TOTP_WINDOW; offset += 1) {
    const step = currentStep + offset;
    if (lastAcceptedStep !== null && step <= lastAcceptedStep) continue;
    const expected = totpCode(secret, timestampMs, offset);
    const left = Buffer.from(expected);
    const right = Buffer.from(supplied);
    if (left.length === right.length && timingSafeEqual(left, right)) return { accepted: true, acceptedStep: step };
  }
  return { accepted: false };
}

export interface RecoveryCodeRecord {
  salt: string;
  digest: string;
}

export function generateRecoveryCodes(count = 10): string[] {
  if (!Number.isInteger(count) || count < 1 || count > 100) throw new Error('Recovery code count is out of range.');
  return Array.from({ length: count }, () => randomBytes(10).toString('hex').toUpperCase());
}

export function hashRecoveryCode(code: string, salt = randomBytes(16).toString('hex')): RecoveryCodeRecord {
  const normalized = normalizeRecoveryCode(code);
  if (!normalized) throw new Error('Recovery code cannot be blank.');
  return { salt, digest: hashOpaqueToken(`${salt}:${normalized}`) };
}

export function verifyRecoveryCode(code: string, record: RecoveryCodeRecord): boolean {
  const candidate = hashRecoveryCode(code, record.salt).digest;
  const left = Buffer.from(candidate, 'hex');
  const right = Buffer.from(record.digest, 'hex');
  return left.length === right.length && timingSafeEqual(left, right);
}

function normalizeRecoveryCode(value: string): string {
  return value.trim().replace(/[\s-]/g, '').toUpperCase();
}

function assertKey(key: Uint8Array): void {
  if (key.byteLength !== 32) throw new Error('TOTP encryption key must be exactly 32 bytes.');
}

function base64(value: Uint8Array): string {
  return Buffer.from(value).toString('base64');
}

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function base32Encode(value: Uint8Array): string {
  let output = '';
  let buffer = 0;
  let bits = 0;
  for (const byte of value) {
    buffer = (buffer << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32[(buffer >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += BASE32[(buffer << (5 - bits)) & 31];
  return output;
}

function base32Decode(value: string): Buffer {
  const normalized = value.replace(/=+$/, '').replace(/\s/g, '').toUpperCase();
  let buffer = 0;
  let bits = 0;
  const bytes: number[] = [];
  for (const char of normalized) {
    const index = BASE32.indexOf(char);
    if (index < 0) throw new Error('Invalid base32 TOTP secret.');
    buffer = (buffer << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((buffer >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}
