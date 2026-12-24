import { lstat, readFile } from 'node:fs/promises';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

export const TENANT_KEY_BYTES = 32;
export const TENANT_KEY_NONCE_BYTES = 12;
export const TENANT_KEY_AUTH_TAG_BYTES = 16;
export const TENANT_KEY_ENVELOPE_VERSION = 1 as const;
export const TENANT_KEY_ALGORITHM = 'aes-256-gcm' as const;

const TENANT_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface TenantKeyEnvelope {
  readonly version: typeof TENANT_KEY_ENVELOPE_VERSION;
  readonly algorithm: typeof TENANT_KEY_ALGORITHM;
  readonly tenantId: string;
  readonly nonce: string;
  readonly ciphertext: string;
  readonly authTag: string;
}

export interface CreatedTenantKeyEnvelope {
  /** The only copy intended for delivery to the tenant worker. */
  readonly tenantKey: Buffer;
  /** JSON envelope containing ciphertext, never the raw tenant key. */
  readonly envelope: string;
}

export class TenantKeyError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
    this.name = 'TenantKeyError';
  }
}

export function isTenantUuid(value: unknown): value is string {
  return typeof value === 'string' && TENANT_ID_PATTERN.test(value);
}

/**
 * Generates and seals one random tenant key. The returned key is a caller-owned
 * Buffer and should be zeroed as soon as the worker has accepted it.
 */
export function createTenantKeyEnvelope(tenantId: string, masterKey: Uint8Array): CreatedTenantKeyEnvelope {
  const normalizedTenantId = normalizeTenantId(tenantId);
  const tenantKey = randomBytes(TENANT_KEY_BYTES);
  try {
    return { tenantKey, envelope: sealTenantKey(normalizedTenantId, tenantKey, masterKey) };
  } catch (error) {
    tenantKey.fill(0);
    throw error;
  }
}

/** Opens an envelope only when its tenant binding and AEAD tag both validate. */
export function decryptTenantKeyEnvelope(tenantId: string, envelope: string, masterKey: Uint8Array): Buffer {
  const normalizedTenantId = normalizeTenantId(tenantId);
  const parsed = parseTenantKeyEnvelope(envelope);
  if (parsed.tenantId !== normalizedTenantId) {
    throw new TenantKeyError('TENANT_MISMATCH', 'Tenant key envelope is bound to a different tenant.');
  }

  const key = copyKey(masterKey, 'master key');
  const nonce = decodeBase64Url(parsed.nonce, TENANT_KEY_NONCE_BYTES, 'nonce');
  const ciphertext = decodeBase64Url(parsed.ciphertext, TENANT_KEY_BYTES, 'ciphertext');
  const authTag = decodeBase64Url(parsed.authTag, TENANT_KEY_AUTH_TAG_BYTES, 'auth tag');
  let plaintext: Buffer | undefined;
  try {
    const decipher = createDecipheriv(TENANT_KEY_ALGORITHM, key, nonce);
    decipher.setAAD(Buffer.from(normalizedTenantId, 'utf8'));
    decipher.setAuthTag(authTag);
    plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    if (plaintext.byteLength !== TENANT_KEY_BYTES) {
      plaintext.fill(0);
      plaintext = undefined;
      throw new Error('Unexpected tenant key length.');
    }
    return plaintext;
  } catch {
    plaintext?.fill(0);
    throw new TenantKeyError('KEY_AUTHENTICATION_FAILED', 'Tenant key envelope authentication failed.');
  } finally {
    key.fill(0);
    nonce.fill(0);
    ciphertext.fill(0);
    authTag.fill(0);
  }
}

/** Re-wraps the existing tenant key with a new appliance master key. */
export function rewrapTenantKeyEnvelope(
  tenantId: string,
  envelope: string,
  currentMasterKey: Uint8Array,
  nextMasterKey: Uint8Array,
): string {
  const tenantKey = decryptTenantKeyEnvelope(tenantId, envelope, currentMasterKey);
  try {
    return sealTenantKey(normalizeTenantId(tenantId), tenantKey, nextMasterKey);
  } finally {
    tenantKey.fill(0);
  }
}

/** Strictly parses the versioned, JSON-safe envelope representation. */
export function parseTenantKeyEnvelope(envelope: string): TenantKeyEnvelope {
  if (typeof envelope !== 'string' || envelope.length === 0) {
    throw new TenantKeyError('INVALID_ENVELOPE', 'Tenant key envelope must be non-empty text.');
  }
  let value: unknown;
  try {
    value = JSON.parse(envelope);
  } catch {
    throw new TenantKeyError('INVALID_ENVELOPE', 'Tenant key envelope is not valid JSON.');
  }
  if (!isRecord(value)
    || value.version !== TENANT_KEY_ENVELOPE_VERSION
    || value.algorithm !== TENANT_KEY_ALGORITHM
    || !isTenantUuid(value.tenantId)
    || typeof value.nonce !== 'string'
    || typeof value.ciphertext !== 'string'
    || typeof value.authTag !== 'string') {
    throw new TenantKeyError('INVALID_ENVELOPE', 'Tenant key envelope has an unsupported format.');
  }
  const expectedFields = ['algorithm', 'authTag', 'ciphertext', 'nonce', 'tenantId', 'version'];
  if (Object.keys(value).sort().join(',') !== expectedFields.join(',')) {
    throw new TenantKeyError('INVALID_ENVELOPE', 'Tenant key envelope contains unsupported fields.');
  }
  // Decode here as well as during decryption so malformed envelopes fail before
  // any crypto operation and cannot be mistaken for a valid version.
  decodeBase64Url(value.nonce, TENANT_KEY_NONCE_BYTES, 'nonce');
  decodeBase64Url(value.ciphertext, TENANT_KEY_BYTES, 'ciphertext');
  decodeBase64Url(value.authTag, TENANT_KEY_AUTH_TAG_BYTES, 'auth tag');
  return {
    version: TENANT_KEY_ENVELOPE_VERSION,
    algorithm: TENANT_KEY_ALGORITHM,
    tenantId: value.tenantId.toLowerCase(),
    nonce: value.nonce,
    ciphertext: value.ciphertext,
    authTag: value.authTag,
  };
}

/** Reads a root-only raw, hex, or base64url master-key file. */
export async function readMasterKeyFile(filePath: string): Promise<Buffer> {
  if (typeof filePath !== 'string' || !filePath.startsWith('/') || filePath.includes('\0')) {
    throw new TenantKeyError('INVALID_MASTER_KEY_FILE', 'Master-key path must be an absolute path.');
  }
  let stats;
  try {
    stats = await lstat(filePath);
  } catch {
    throw new TenantKeyError('MASTER_KEY_UNAVAILABLE', 'Master-key file is unavailable.');
  }
  if (stats.isSymbolicLink() || !stats.isFile() || (stats.mode & 0o077) !== 0) {
    throw new TenantKeyError('INSECURE_MASTER_KEY_FILE', 'Master-key file must be a non-symlink readable only by its owner.');
  }
  const raw = await readFile(filePath);
  if (raw.byteLength === TENANT_KEY_BYTES) return raw;

  const encoded = raw.toString('utf8').trim();
  if (/^[0-9a-f]{64}$/i.test(encoded)) return Buffer.from(encoded, 'hex');
  if (/^[A-Za-z0-9_-]+$/.test(encoded)) {
    const decoded = Buffer.from(encoded, 'base64url');
    if (decoded.byteLength === TENANT_KEY_BYTES && decoded.toString('base64url') === encoded) return decoded;
  }
  throw new TenantKeyError('INVALID_MASTER_KEY', `Master key must be exactly ${TENANT_KEY_BYTES} bytes.`);
}

function sealTenantKey(tenantId: string, tenantKey: Uint8Array, masterKey: Uint8Array): string {
  const plaintext = copyKey(tenantKey, 'tenant key');
  const key = copyKey(masterKey, 'master key');
  const nonce = randomBytes(TENANT_KEY_NONCE_BYTES);
  try {
    const cipher = createCipheriv(TENANT_KEY_ALGORITHM, key, nonce);
    cipher.setAAD(Buffer.from(tenantId, 'utf8'));
    const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
    const authTag = cipher.getAuthTag();
    const encoded: TenantKeyEnvelope = {
      version: TENANT_KEY_ENVELOPE_VERSION,
      algorithm: TENANT_KEY_ALGORITHM,
      tenantId,
      nonce: nonce.toString('base64url'),
      ciphertext: ciphertext.toString('base64url'),
      authTag: authTag.toString('base64url'),
    };
    return JSON.stringify(encoded);
  } finally {
    plaintext.fill(0);
    key.fill(0);
    nonce.fill(0);
  }
}

function parseKey(value: Uint8Array, label: string): Buffer {
  if (!(value instanceof Uint8Array) || value.byteLength !== TENANT_KEY_BYTES) {
    throw new TenantKeyError('INVALID_KEY', `${label} must be exactly ${TENANT_KEY_BYTES} bytes.`);
  }
  return Buffer.from(value);
}

function copyKey(value: Uint8Array, label: string): Buffer { return parseKey(value, label); }

function normalizeTenantId(tenantId: string): string {
  if (!isTenantUuid(tenantId)) throw new TenantKeyError('INVALID_TENANT', 'Tenant ID must be a UUID.');
  return tenantId.toLowerCase();
}

function decodeBase64Url(value: string, expectedBytes: number, label: string): Buffer {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new TenantKeyError('INVALID_ENVELOPE', `Tenant key envelope ${label} is invalid.`);
  const decoded = Buffer.from(value, 'base64url');
  if (decoded.byteLength !== expectedBytes || decoded.toString('base64url') !== value) {
    throw new TenantKeyError('INVALID_ENVELOPE', `Tenant key envelope ${label} has an invalid length.`);
  }
  return decoded;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
