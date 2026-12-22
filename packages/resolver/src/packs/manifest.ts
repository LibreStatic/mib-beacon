import {
  DEFAULT_TRUSTED_PUBLISHERS,
  findTrustedPublisherKey,
  type TrustedKeyData,
  type TrustedPublisherKeyMatch,
  type TrustedPublisherRegistry,
} from './trusted-publishers';

export const MAX_MANIFEST_BYTES = 2 * 1024 * 1024;
export const MAX_PACKS = 500;
export const MAX_FILES = 5_000;
export const MAX_MODULES = 50_000;

const MAX_JSON_DEPTH = 100;
const SHA256_HEX = /^[a-f0-9]{64}$/;
const RFC3339 = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/;

export type ManifestBinary = string | Uint8Array | ArrayBuffer;

export interface PackLicense {
  readonly name: string;
  readonly url: string;
  readonly redistributable: boolean;
}

export interface PackFile {
  readonly module: string;
  readonly url: string;
  readonly sha256: string;
  readonly bytes: number;
}

export interface MibPack {
  readonly id: string;
  readonly version: string;
  readonly displayName: string;
  readonly license: PackLicense;
  readonly downloadBytes: number;
  readonly installedBytes: number;
  readonly files: readonly PackFile[];
}

export interface PackManifest {
  readonly schemaVersion: 1;
  readonly publisher: string;
  readonly keyId: string;
  readonly generatedAt: string;
  readonly expiresAt: string;
  readonly packs: readonly MibPack[];
  /** Present when this manifest's key replaces an earlier one (the overlap manifest). */
  readonly keyRotation?: PackKeyRotation;
}

export interface PackKeyRotation {
  /** Raw Ed25519 public key being replaced, base64 or hexadecimal. */
  readonly previousPublicKey: string;
  /** That key's detached signature over {@link keyRotationStatement}. */
  readonly signature: string;
}

/**
 * The bytes the previous key signs to hand a publisher over to a new key. It names
 * the publisher and both keys, so it cannot be reused for any other key.
 */
export function keyRotationStatement(statement: {
  readonly publisher: string;
  readonly keyId: string;
  readonly keyFingerprint: string;
  readonly previousKeyFingerprint: string;
}): Uint8Array {
  return new TextEncoder().encode(
    canonicalizeJcs({ type: 'mibbeacon-pack-key-rotation-v1', ...statement }),
  );
}

export interface ManifestSignatureEnvelope {
  readonly algorithm: string;
  readonly value: ManifestBinary;
}

export type ManifestSignature = ManifestBinary | ManifestSignatureEnvelope;

export interface ManifestSubtleCrypto {
  importKey(
    format: 'raw',
    keyData: Uint8Array,
    algorithm: { readonly name: 'Ed25519' },
    extractable: boolean,
    keyUsages: readonly ['verify'],
  ): Promise<unknown>;
  verify(
    algorithm: { readonly name: 'Ed25519' },
    key: unknown,
    signature: Uint8Array,
    data: Uint8Array,
  ): Promise<boolean>;
  digest(algorithm: 'SHA-256', data: Uint8Array): Promise<ArrayBuffer>;
}

export type ManifestCrypto = ManifestSubtleCrypto | { readonly subtle: ManifestSubtleCrypto };

export interface VerifyPackManifestOptions {
  /** The URL requested for the manifest. It must be HTTPS. */
  readonly manifestUrl: string;
  /** The complete URL chain observed while following redirects, if any. */
  readonly redirectChain?: readonly string[];
  readonly trustedPublishers?: TrustedPublisherRegistry;
  /** An optional caller policy that can only narrow registry origins. */
  readonly allowedOrigins?: readonly string[];
  readonly expectedKeyFingerprint?: string;
  readonly now?: number | Date;
  readonly crypto?: ManifestCrypto;
}

export interface VerifySignedPackManifestInput extends VerifyPackManifestOptions {
  /** Raw UTF-8 JSON, or an already parsed JSON value for non-network callers. */
  readonly manifest: unknown;
  /** Detached Ed25519 signature; an inline top-level `signature` is also accepted. */
  readonly signature?: ManifestSignature;
}

export interface VerifiedPackManifest {
  readonly manifest: PackManifest;
  readonly canonicalBytes: Uint8Array;
  readonly manifestBytes: number;
  readonly signature: Uint8Array;
  readonly publisher: string;
  readonly keyId: string;
  readonly keyFingerprint: string;
  readonly sourceOrigin: string;
  /** Fingerprint of the key that signed this manifest's rotation statement, if it has one. */
  readonly rotatedFromFingerprint?: string;
}

export type ManifestErrorCode =
  | 'MANIFEST_TOO_LARGE'
  | 'INVALID_JSON'
  | 'DUPLICATE_JSON_KEY'
  | 'INVALID_MANIFEST'
  | 'INVALID_SIGNATURE_ENCODING'
  | 'UNSUPPORTED_SIGNATURE'
  | 'UNKNOWN_KEY'
  | 'REVOKED_KEY'
  | 'INVALID_PUBLIC_KEY'
  | 'INVALID_SIGNATURE'
  | 'CRYPTO_UNAVAILABLE'
  | 'CRYPTO_FAILURE'
  | 'INSECURE_URL'
  | 'ORIGIN_NOT_ALLOWED'
  | 'REDIRECT_ORIGIN_NOT_ALLOWED'
  | 'INVALID_TRUST_CONFIGURATION'
  | 'EXPIRED'
  | 'NOT_YET_VALID'
  | 'INVALID_TIME_RANGE'
  | 'TOO_MANY_PACKS'
  | 'TOO_MANY_FILES'
  | 'TOO_MANY_MODULES'
  | 'DUPLICATE_PACK'
  | 'DUPLICATE_FILE'
  | 'DUPLICATE_MODULE'
  | 'INVALID_HASH'
  | 'INVALID_SIZE'
  | 'SIZE_MISMATCH';

export class ManifestVerificationError extends Error {
  constructor(
    readonly code: ManifestErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'ManifestVerificationError';
  }
}

/** RFC 8785 JSON Canonicalization Scheme for JSON-compatible values. */
export function canonicalizeJcs(value: unknown): string {
  return canonicalizeValue(value, new Set<object>());
}

export const canonicalizeJson = canonicalizeJcs;

export async function verifySignedPackManifest(
  input: VerifySignedPackManifestInput,
): Promise<VerifiedPackManifest>;
export async function verifySignedPackManifest(
  manifest: unknown,
  signature: ManifestSignature,
  options: VerifyPackManifestOptions,
): Promise<VerifiedPackManifest>;
export async function verifySignedPackManifest(
  inputOrManifest: VerifySignedPackManifestInput | unknown,
  signatureOrOptions?: ManifestSignature,
  legacyOptions?: VerifyPackManifestOptions,
): Promise<VerifiedPackManifest> {
  const input = normalizeVerificationInput(inputOrManifest, signatureOrOptions, legacyOptions);
  const parsed = parseManifestInput(input.manifest);
  const inlineSignature = readInlineSignature(parsed.value);
  const detachedSignature = input.signature ?? inlineSignature;
  if (!detachedSignature) {
    throw new ManifestVerificationError('INVALID_SIGNATURE_ENCODING', 'Manifest signature is missing');
  }
  if (input.signature && inlineSignature) {
    const detached = decodeSignature(input.signature);
    const inline = decodeSignature(inlineSignature);
    if (!bytesEqual(detached, inline)) {
      throw new ManifestVerificationError(
        'INVALID_SIGNATURE',
        'Detached and inline manifest signatures do not match',
      );
    }
  }

  const unsignedManifest = withoutInlineSignature(parsed.value);
  const canonical = canonicalizeJcs(unsignedManifest);
  const canonicalBytes = new TextEncoder().encode(canonical);
  const manifestUrl = parseHttpsUrl(input.manifestUrl, 'manifest');
  const publisher = requiredString(unsignedManifest, 'publisher');
  const keyId = requiredString(unsignedManifest, 'keyId');
  const registry = input.trustedPublishers ?? DEFAULT_TRUSTED_PUBLISHERS;
  const trustedKey = findTrustedPublisherKey(registry, publisher, keyId);
  if (!trustedKey) {
    throw new ManifestVerificationError(
      'UNKNOWN_KEY',
      `No trusted key is registered for publisher ${publisher} and key ${keyId}`,
    );
  }
  if (trustedKey.publisherRevoked || trustedKey.key.revoked) {
    throw new ManifestVerificationError('REVOKED_KEY', `Publisher key ${keyId} is revoked`);
  }

  const allowedOrigins = buildOriginPolicy(manifestUrl, trustedKey, input.allowedOrigins);
  validateRedirects(input.redirectChain ?? [], allowedOrigins);
  if (!allowedOrigins.has(manifestUrl.origin)) {
    throw new ManifestVerificationError(
      'ORIGIN_NOT_ALLOWED',
      `Manifest origin ${manifestUrl.origin} is not trusted for publisher ${publisher}`,
    );
  }
  validateManifestUrlAllowlist(manifestUrl, trustedKey);

  const subtle = resolveSubtle(input.crypto);
  const publicKey = decodePublicKey(trustedKey.key.publicKey);
  const signature = decodeSignature(detachedSignature);
  const keyFingerprint = await sha256Fingerprint(subtle, publicKey);
  validateFingerprint(keyFingerprint, trustedKey.key.fingerprint, input.expectedKeyFingerprint);

  if (!(await verifyEd25519(subtle, publicKey, signature, canonicalBytes))) {
    throw new ManifestVerificationError('INVALID_SIGNATURE', 'Manifest signature is invalid');
  }
  const rotatedFromFingerprint = await verifyKeyRotation(subtle, unsignedManifest.keyRotation, {
    publisher,
    keyId,
    keyFingerprint,
  });

  const manifest = validateManifest(unsignedManifest, input.now, allowedOrigins);
  return {
    manifest,
    canonicalBytes,
    manifestBytes: parsed.byteLength,
    signature,
    publisher,
    keyId,
    keyFingerprint,
    sourceOrigin: manifestUrl.origin,
    ...(rotatedFromFingerprint ? { rotatedFromFingerprint } : {}),
  };
}

async function verifyEd25519(
  subtle: ManifestSubtleCrypto,
  publicKey: Uint8Array,
  signature: Uint8Array,
  data: Uint8Array,
): Promise<boolean> {
  let cryptoKey: unknown;
  try {
    cryptoKey = await subtle.importKey('raw', publicKey, { name: 'Ed25519' }, false, ['verify']);
  } catch (error) {
    throw new ManifestVerificationError(
      'CRYPTO_FAILURE',
      `Unable to import trusted Ed25519 key: ${errorMessage(error)}`,
    );
  }
  try {
    return await subtle.verify({ name: 'Ed25519' }, cryptoKey, signature, data);
  } catch (error) {
    throw new ManifestVerificationError(
      'CRYPTO_FAILURE',
      `Unable to verify Ed25519 manifest signature: ${errorMessage(error)}`,
    );
  }
}

/** Returns the previous key's fingerprint when its statement over the new key verifies. */
async function verifyKeyRotation(
  subtle: ManifestSubtleCrypto,
  value: unknown,
  next: { publisher: string; keyId: string; keyFingerprint: string },
): Promise<string | undefined> {
  if (value === undefined) return undefined;
  if (!isRecord(value)) {
    throw new ManifestVerificationError('INVALID_MANIFEST', 'keyRotation must be an object');
  }
  const previousKey = decodePublicKey(requiredString(value, 'previousPublicKey'));
  const previousKeyFingerprint = await sha256Fingerprint(subtle, previousKey);
  const valid = await verifyEd25519(
    subtle,
    previousKey,
    decodeSignature(requiredString(value, 'signature')),
    keyRotationStatement({ ...next, previousKeyFingerprint }),
  );
  if (!valid) {
    throw new ManifestVerificationError('INVALID_SIGNATURE', 'Key rotation statement is invalid');
  }
  return previousKeyFingerprint;
}

export function verifyPackManifest(
  input: VerifySignedPackManifestInput,
): Promise<VerifiedPackManifest>;
export function verifyPackManifest(
  manifest: unknown,
  signature: ManifestSignature,
  options: VerifyPackManifestOptions,
): Promise<VerifiedPackManifest>;
export function verifyPackManifest(
  inputOrManifest: VerifySignedPackManifestInput | unknown,
  signatureOrOptions?: ManifestSignature,
  legacyOptions?: VerifyPackManifestOptions,
): Promise<VerifiedPackManifest> {
  if (legacyOptions && signatureOrOptions) {
    return verifySignedPackManifest(inputOrManifest, signatureOrOptions, legacyOptions);
  }
  return verifySignedPackManifest(inputOrManifest as VerifySignedPackManifestInput);
}

function normalizeVerificationInput(
  inputOrManifest: VerifySignedPackManifestInput | unknown,
  signatureOrOptions: ManifestSignature | undefined,
  legacyOptions: VerifyPackManifestOptions | undefined,
): VerifySignedPackManifestInput {
  if (legacyOptions) {
    if (!signatureOrOptions) {
      throw new ManifestVerificationError('INVALID_SIGNATURE_ENCODING', 'Manifest signature is missing');
    }
    return {
      ...legacyOptions,
      manifest: inputOrManifest,
      signature: signatureOrOptions,
    };
  }
  if (!isRecord(inputOrManifest) || typeof inputOrManifest.manifestUrl !== 'string') {
    throw new ManifestVerificationError(
      'INVALID_MANIFEST',
      'Manifest verification requires an input object with manifestUrl',
    );
  }
  return inputOrManifest as unknown as VerifySignedPackManifestInput;
}

function parseManifestInput(input: unknown): { value: Record<string, unknown>; byteLength: number } {
  if (typeof input === 'string') {
    const byteLength = utf8ByteLength(input);
    enforceManifestByteLimit(byteLength);
    rejectDuplicateJsonKeys(input);
    return { value: parseJsonObject(input), byteLength };
  }
  if (input instanceof Uint8Array || input instanceof ArrayBuffer) {
    const bytes = input instanceof Uint8Array ? new Uint8Array(input) : new Uint8Array(input);
    enforceManifestByteLimit(bytes.byteLength);
    if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
      throw new ManifestVerificationError('INVALID_JSON', 'Manifest JSON must not contain a UTF-8 BOM');
    }
    let text: string;
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      throw new ManifestVerificationError('INVALID_JSON', 'Manifest is not valid UTF-8 JSON');
    }
    rejectDuplicateJsonKeys(text);
    return { value: parseJsonObject(text), byteLength: bytes.byteLength };
  }
  if (!isRecord(input)) {
    throw new ManifestVerificationError('INVALID_MANIFEST', 'Manifest must be a JSON object');
  }
  const byteLength = utf8ByteLength(canonicalizeJcs(input));
  enforceManifestByteLimit(byteLength);
  return { value: input, byteLength };
}

function parseJsonObject(text: string): Record<string, unknown> {
  let value: unknown;
  try {
    value = JSON.parse(text) as unknown;
  } catch {
    throw new ManifestVerificationError('INVALID_JSON', 'Manifest is not valid JSON');
  }
  if (!isRecord(value) || Array.isArray(value)) {
    throw new ManifestVerificationError('INVALID_MANIFEST', 'Manifest root must be a JSON object');
  }
  return value;
}

function readInlineSignature(value: Record<string, unknown>): ManifestSignature | undefined {
  if (!hasOwn(value, 'signature')) return undefined;
  const signature = value.signature;
  if (typeof signature === 'string' || signature instanceof Uint8Array || signature instanceof ArrayBuffer) {
    return signature;
  }
  if (isRecord(signature) && typeof signature.algorithm === 'string') {
    if (!hasOwn(signature, 'value')) {
      throw new ManifestVerificationError('INVALID_SIGNATURE_ENCODING', 'Signature value is missing');
    }
    return {
      algorithm: signature.algorithm,
      value: signature.value as ManifestBinary,
    };
  }
  throw new ManifestVerificationError('INVALID_SIGNATURE_ENCODING', 'Manifest signature metadata is invalid');
}

function withoutInlineSignature(value: Record<string, unknown>): Record<string, unknown> {
  if (!hasOwn(value, 'signature')) return value;
  const result = Object.create(null) as Record<string, unknown>;
  for (const [key, entry] of Object.entries(value)) {
    if (key !== 'signature') defineOwn(result, key, entry);
  }
  return result;
}

function validateManifest(
  value: Record<string, unknown>,
  nowInput: number | Date | undefined,
  allowedOrigins: ReadonlySet<string>,
): PackManifest {
  if (value.schemaVersion !== 1) {
    throw new ManifestVerificationError('INVALID_MANIFEST', 'Unsupported manifest schemaVersion');
  }
  const generatedAt = requiredString(value, 'generatedAt');
  const expiresAt = requiredString(value, 'expiresAt');
  const generatedMs = parseTimestamp(generatedAt, 'generatedAt');
  const expiresMs = parseTimestamp(expiresAt, 'expiresAt');
  if (expiresMs <= generatedMs) {
    throw new ManifestVerificationError('INVALID_TIME_RANGE', 'Manifest expiresAt must be after generatedAt');
  }
  const now = nowInput === undefined ? Date.now() : nowInput instanceof Date ? nowInput.getTime() : nowInput;
  if (!Number.isFinite(now)) {
    throw new ManifestVerificationError('INVALID_TIME_RANGE', 'Verification clock is invalid');
  }
  if (generatedMs > now) {
    throw new ManifestVerificationError('NOT_YET_VALID', 'Manifest generatedAt is in the future');
  }
  if (expiresMs <= now) {
    throw new ManifestVerificationError('EXPIRED', 'Manifest has expired');
  }

  const packsValue = value.packs;
  if (!Array.isArray(packsValue)) {
    throw new ManifestVerificationError('INVALID_MANIFEST', 'Manifest packs must be an array');
  }
  if (packsValue.length > MAX_PACKS) {
    throw new ManifestVerificationError('TOO_MANY_PACKS', `Manifest contains more than ${MAX_PACKS} packs`);
  }

  const packs: MibPack[] = [];
  const packIds = new Set<string>();
  const fileUrls = new Set<string>();
  const moduleNames = new Set<string>();
  let totalFiles = 0;
  let totalModules = 0;
  for (const packValue of packsValue) {
    if (!isRecord(packValue) || Array.isArray(packValue)) {
      throw new ManifestVerificationError('INVALID_MANIFEST', 'Pack entry must be an object');
    }
    const id = boundedString(packValue, 'id', 'pack ID');
    const normalizedId = id.toLowerCase();
    if (packIds.has(normalizedId)) {
      throw new ManifestVerificationError('DUPLICATE_PACK', `Duplicate pack ID ${id}`);
    }
    packIds.add(normalizedId);
    const version = boundedString(packValue, 'version', 'pack version');
    const displayName = boundedString(packValue, 'displayName', 'pack display name');
    const license = validateLicense(packValue.license, allowedOrigins);
    const downloadBytes = safeByteCount(packValue, 'downloadBytes');
    const installedBytes = safeByteCount(packValue, 'installedBytes');
    if (installedBytes < downloadBytes) {
      throw new ManifestVerificationError(
        'SIZE_MISMATCH',
        `Pack ${id} installedBytes is smaller than downloadBytes`,
      );
    }
    if (!Array.isArray(packValue.files) || packValue.files.length === 0) {
      throw new ManifestVerificationError('INVALID_MANIFEST', `Pack ${id} files must be a non-empty array`);
    }
    totalFiles += packValue.files.length;
    totalModules += packValue.files.length;
    if (totalFiles > MAX_FILES) {
      throw new ManifestVerificationError('TOO_MANY_FILES', `Manifest contains more than ${MAX_FILES} files`);
    }
    if (totalModules > MAX_MODULES) {
      throw new ManifestVerificationError('TOO_MANY_MODULES', `Manifest contains more than ${MAX_MODULES} modules`);
    }

    const files: PackFile[] = [];
    let declaredFileBytes = 0;
    for (const fileValue of packValue.files) {
      if (!isRecord(fileValue) || Array.isArray(fileValue)) {
        throw new ManifestVerificationError('INVALID_MANIFEST', `Pack ${id} file entry must be an object`);
      }
      const module = boundedString(fileValue, 'module', 'module name');
      if (!/^[A-Za-z][A-Za-z0-9-]*$/.test(module)) {
        throw new ManifestVerificationError('INVALID_MANIFEST', `Invalid module name ${module}`);
      }
      const normalizedModule = module.toUpperCase();
      if (moduleNames.has(normalizedModule)) {
        throw new ManifestVerificationError('DUPLICATE_MODULE', `Duplicate module ${module}`);
      }
      moduleNames.add(normalizedModule);
      const fileUrl = parseHttpsUrl(requiredString(fileValue, 'url'), 'file');
      if (!allowedOrigins.has(fileUrl.origin)) {
        throw new ManifestVerificationError(
          'ORIGIN_NOT_ALLOWED',
          `File origin ${fileUrl.origin} is not trusted for publisher ${value.publisher as string}`,
        );
      }
      const normalizedUrl = fileUrl.href;
      if (fileUrls.has(normalizedUrl)) {
        throw new ManifestVerificationError('DUPLICATE_FILE', `Duplicate file URL ${normalizedUrl}`);
      }
      fileUrls.add(normalizedUrl);
      const sha256 = requiredString(fileValue, 'sha256');
      if (!SHA256_HEX.test(sha256)) {
        throw new ManifestVerificationError('INVALID_HASH', `Invalid SHA-256 hash for module ${module}`);
      }
      const bytes = safeByteCount(fileValue, 'bytes');
      declaredFileBytes = addSafeBytes(declaredFileBytes, bytes);
      files.push({ module, url: normalizedUrl, sha256, bytes });
    }
    if (declaredFileBytes !== downloadBytes) {
      throw new ManifestVerificationError(
        'SIZE_MISMATCH',
        `Pack ${id} downloadBytes does not equal the sum of file bytes`,
      );
    }
    packs.push({
      id,
      version,
      displayName,
      license,
      downloadBytes,
      installedBytes,
      files,
    });
  }

  return {
    schemaVersion: 1,
    publisher: requiredString(value, 'publisher'),
    keyId: requiredString(value, 'keyId'),
    generatedAt,
    expiresAt,
    packs,
    ...(value.keyRotation ? { keyRotation: value.keyRotation as PackKeyRotation } : {}),
  };
}

function validateLicense(value: unknown, allowedOrigins: ReadonlySet<string>): PackLicense {
  if (!isRecord(value) || Array.isArray(value)) {
    throw new ManifestVerificationError('INVALID_MANIFEST', 'Pack license must be an object');
  }
  const name = boundedString(value, 'name', 'license name');
  const url = parseHttpsUrl(requiredString(value, 'url'), 'license');
  if (!allowedOrigins.has(url.origin)) {
    throw new ManifestVerificationError('ORIGIN_NOT_ALLOWED', `License origin ${url.origin} is not trusted`);
  }
  if (typeof value.redistributable !== 'boolean') {
    throw new ManifestVerificationError('INVALID_MANIFEST', 'License redistributable must be boolean');
  }
  return { name, url: url.href, redistributable: value.redistributable };
}

function buildOriginPolicy(
  manifestUrl: URL,
  trustedKey: TrustedPublisherKeyMatch,
  requestedOrigins: readonly string[] | undefined,
): Set<string> {
  const trustedOrigins = trustedKey.allowedOrigins
    ? normalizeOriginList(trustedKey.allowedOrigins, 'trusted publisher')
    : undefined;
  const callerOrigins = requestedOrigins
    ? normalizeOriginList(requestedOrigins, 'caller')
    : undefined;
  const values = trustedOrigins && callerOrigins
    ? callerOrigins.filter((origin) => trustedOrigins.includes(origin))
    : trustedOrigins ?? callerOrigins ?? [manifestUrl.origin];
  return new Set(values);
}

function validateRedirects(redirectChain: readonly string[], allowedOrigins: ReadonlySet<string>): void {
  for (const redirect of redirectChain) {
    const url = parseHttpsUrl(redirect, 'redirect');
    if (!allowedOrigins.has(url.origin)) {
      throw new ManifestVerificationError(
        'REDIRECT_ORIGIN_NOT_ALLOWED',
        `Redirect origin ${url.origin} is not trusted`,
      );
    }
  }
}

function validateManifestUrlAllowlist(url: URL, trustedKey: TrustedPublisherKeyMatch): void {
  if (!trustedKey.manifestUrls) return;
  const allowedUrls = trustedKey.manifestUrls.map((value) => {
    try {
      return parseHttpsUrl(value, 'trusted manifest').href;
    } catch (error) {
      if (error instanceof ManifestVerificationError) {
        throw new ManifestVerificationError('INVALID_TRUST_CONFIGURATION', error.message);
      }
      throw error;
    }
  });
  if (!allowedUrls.includes(url.href)) {
    throw new ManifestVerificationError('ORIGIN_NOT_ALLOWED', `Manifest URL ${url.href} is not allowlisted`);
  }
}

function parseHttpsUrl(value: string, kind: string): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new ManifestVerificationError('INSECURE_URL', `${kind} URL is invalid`);
  }
  if (url.protocol !== 'https:') {
    throw new ManifestVerificationError('INSECURE_URL', `${kind} URL must use HTTPS`);
  }
  if (url.username || url.password || url.hash || url.origin === 'null') {
    throw new ManifestVerificationError('INSECURE_URL', `${kind} URL contains unsafe URL components`);
  }
  return url;
}

function normalizeOriginList(values: readonly string[], source: string): string[] {
  const origins: string[] = [];
  for (const value of values) {
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      throw new ManifestVerificationError('INVALID_TRUST_CONFIGURATION', `${source} origin is invalid`);
    }
    if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
      throw new ManifestVerificationError(
        'INVALID_TRUST_CONFIGURATION',
        `${source} origins must be HTTPS origins without paths or credentials`,
      );
    }
    origins.push(url.origin);
  }
  return [...new Set(origins)];
}

function resolveSubtle(crypto: ManifestCrypto | undefined): ManifestSubtleCrypto {
  const supplied = crypto && 'subtle' in crypto ? crypto.subtle : crypto;
  const runtime = (globalThis as unknown as { crypto?: { subtle?: ManifestSubtleCrypto } }).crypto?.subtle;
  const subtle = supplied ?? runtime;
  if (!subtle || typeof subtle.importKey !== 'function' || typeof subtle.verify !== 'function' || typeof subtle.digest !== 'function') {
    throw new ManifestVerificationError(
      'CRYPTO_UNAVAILABLE',
      'Ed25519 verification requires a WebCrypto subtle implementation',
    );
  }
  return subtle;
}

async function sha256Fingerprint(subtle: ManifestSubtleCrypto, publicKey: Uint8Array): Promise<string> {
  try {
    const digest = new Uint8Array(await subtle.digest('SHA-256', publicKey));
    return `sha256:${toHex(digest)}`;
  } catch (error) {
    throw new ManifestVerificationError(
      'CRYPTO_FAILURE',
      `Unable to fingerprint trusted public key: ${errorMessage(error)}`,
    );
  }
}

function validateFingerprint(
  actual: string,
  trusted: string | undefined,
  expected: string | undefined,
): void {
  for (const value of [trusted, expected]) {
    if (value === undefined) continue;
    if (normalizeFingerprint(value) !== normalizeFingerprint(actual)) {
      throw new ManifestVerificationError('INVALID_PUBLIC_KEY', 'Trusted public key fingerprint does not match');
    }
  }
}

function decodePublicKey(value: TrustedKeyData): Uint8Array {
  const bytes = decodeBinary(value);
  if (bytes.byteLength !== 32) {
    throw new ManifestVerificationError('INVALID_PUBLIC_KEY', 'Ed25519 public keys must be 32 bytes');
  }
  return bytes;
}

function decodeSignature(value: ManifestSignature): Uint8Array {
  if (isRecord(value) && !(value instanceof Uint8Array) && !(value instanceof ArrayBuffer)) {
    if (value.algorithm !== 'Ed25519') {
      throw new ManifestVerificationError('UNSUPPORTED_SIGNATURE', 'Only Ed25519 signatures are supported');
    }
    if (!hasOwn(value, 'value')) {
      throw new ManifestVerificationError('INVALID_SIGNATURE_ENCODING', 'Signature value is missing');
    }
    return decodeSignature(value.value as ManifestBinary);
  }
  const bytes = decodeBinary(value as ManifestBinary);
  if (bytes.byteLength !== 64) {
    throw new ManifestVerificationError('INVALID_SIGNATURE_ENCODING', 'Ed25519 signatures must be 64 bytes');
  }
  return bytes;
}

function decodeBinary(value: ManifestBinary): Uint8Array {
  if (value instanceof Uint8Array) return new Uint8Array(value);
  if (value instanceof ArrayBuffer) return new Uint8Array(value.slice(0));
  if (typeof value !== 'string') {
    throw new ManifestVerificationError('INVALID_SIGNATURE_ENCODING', 'Binary value must be bytes or encoded text');
  }
  const encoded = value.trim();
  if (encoded.startsWith('hex:')) return decodeHex(encoded.slice(4));
  if (/^[0-9a-fA-F]+$/.test(encoded) && encoded.length % 2 === 0 && (encoded.length === 64 || encoded.length === 128)) {
    return decodeHex(encoded);
  }
  if (!/^[A-Za-z0-9+/_-]*={0,2}$/.test(encoded) || encoded.includes('=') && !/=+$/.test(encoded)) {
    throw new ManifestVerificationError('INVALID_SIGNATURE_ENCODING', 'Binary value is not valid base64');
  }
  const unpadded = encoded.replace(/=/g, '');
  if (unpadded.length % 4 === 1) {
    throw new ManifestVerificationError('INVALID_SIGNATURE_ENCODING', 'Binary base64 has invalid padding');
  }
  const normalized = unpadded.replace(/-/g, '+').replace(/_/g, '/');
  const output: number[] = [];
  for (let offset = 0; offset < normalized.length; offset += 4) {
    const a = base64Value(normalized[offset]);
    const b = base64Value(normalized[offset + 1]);
    const c = normalized[offset + 2] === undefined ? 0 : base64Value(normalized[offset + 2]);
    const d = normalized[offset + 3] === undefined ? 0 : base64Value(normalized[offset + 3]);
    output.push((a << 2) | (b >> 4));
    if (offset + 2 < normalized.length) output.push(((b & 15) << 4) | (c >> 2));
    if (offset + 3 < normalized.length) output.push(((c & 3) << 6) | d);
  }
  return new Uint8Array(output);
}

function decodeHex(value: string): Uint8Array {
  if (!/^[0-9a-fA-F]+$/.test(value) || value.length % 2 !== 0) {
    throw new ManifestVerificationError('INVALID_SIGNATURE_ENCODING', 'Binary hex value is invalid');
  }
  const output = new Uint8Array(value.length / 2);
  for (let index = 0; index < output.length; index += 1) {
    output[index] = Number.parseInt(value.slice(index * 2, index * 2 + 2), 16);
  }
  return output;
}

function base64Value(value: string | undefined): number {
  if (value === undefined) return 0;
  const code = value.charCodeAt(0);
  if (code >= 65 && code <= 90) return code - 65;
  if (code >= 97 && code <= 122) return code - 97 + 26;
  if (code >= 48 && code <= 57) return code - 48 + 52;
  if (value === '+') return 62;
  if (value === '/') return 63;
  throw new ManifestVerificationError('INVALID_SIGNATURE_ENCODING', 'Binary base64 value is invalid');
}

function canonicalizeValue(value: unknown, stack: Set<object>): string {
  if (value === null) return 'null';
  switch (typeof value) {
    case 'string':
      return JSON.stringify(value);
    case 'boolean':
      return value ? 'true' : 'false';
    case 'number': {
      if (!Number.isFinite(value)) {
        throw new ManifestVerificationError('INVALID_MANIFEST', 'Canonical JSON cannot contain non-finite numbers');
      }
      const serialized = JSON.stringify(value);
      if (serialized === undefined) {
        throw new ManifestVerificationError('INVALID_MANIFEST', 'Canonical JSON number is invalid');
      }
      return serialized;
    }
    case 'object': {
      if (stack.has(value)) {
        throw new ManifestVerificationError('INVALID_MANIFEST', 'Manifest contains a cyclic object');
      }
      stack.add(value);
      let result: string;
      if (Array.isArray(value)) {
        result = `[${value.map((entry) => canonicalizeValue(entry, stack)).join(',')}]`;
      } else {
        const prototype = Object.getPrototypeOf(value);
        if (prototype !== Object.prototype && prototype !== null) {
          throw new ManifestVerificationError('INVALID_MANIFEST', 'Manifest contains a non-JSON object');
        }
        const record = value as Record<string, unknown>;
        const entries = Object.keys(record).sort().map((key) => {
          if (!hasOwn(value, key)) {
            throw new ManifestVerificationError('INVALID_MANIFEST', 'Manifest object has an invalid property');
          }
          return `${JSON.stringify(key)}:${canonicalizeValue(record[key], stack)}`;
        });
        result = `{${entries.join(',')}}`;
      }
      stack.delete(value);
      return result;
    }
    default:
      throw new ManifestVerificationError('INVALID_MANIFEST', 'Manifest contains a non-JSON value');
  }
}

function rejectDuplicateJsonKeys(text: string): void {
  let offset = 0;
  scanValue(0);
  skipWhitespace();
  if (offset !== text.length) invalidJson();

  function scanValue(depth: number): void {
    if (depth > MAX_JSON_DEPTH) invalidJson('JSON nesting is too deep');
    skipWhitespace();
    const character = text[offset];
    if (character === '{') return scanObject(depth + 1);
    if (character === '[') return scanArray(depth + 1);
    if (character === '"') {
      scanString();
      return;
    }
    if (character === 't' && text.slice(offset, offset + 4) === 'true') {
      offset += 4;
      return;
    }
    if (character === 'f' && text.slice(offset, offset + 5) === 'false') {
      offset += 5;
      return;
    }
    if (character === 'n' && text.slice(offset, offset + 4) === 'null') {
      offset += 4;
      return;
    }
    const number = text.slice(offset).match(/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/u)?.[0];
    if (number) {
      offset += number.length;
      return;
    }
    invalidJson();
  }

  function scanObject(depth: number): void {
    offset += 1;
    skipWhitespace();
    const keys = new Set<string>();
    if (text[offset] === '}') {
      offset += 1;
      return;
    }
    while (offset < text.length) {
      skipWhitespace();
      if (text[offset] !== '"') invalidJson();
      const key = scanString();
      if (keys.has(key)) {
        throw new ManifestVerificationError('DUPLICATE_JSON_KEY', `Duplicate JSON key ${key}`);
      }
      keys.add(key);
      skipWhitespace();
      if (text[offset] !== ':') invalidJson();
      offset += 1;
      scanValue(depth);
      skipWhitespace();
      if (text[offset] === '}') {
        offset += 1;
        return;
      }
      if (text[offset] !== ',') invalidJson();
      offset += 1;
    }
    invalidJson();
  }

  function scanArray(depth: number): void {
    offset += 1;
    skipWhitespace();
    if (text[offset] === ']') {
      offset += 1;
      return;
    }
    while (offset < text.length) {
      scanValue(depth);
      skipWhitespace();
      if (text[offset] === ']') {
        offset += 1;
        return;
      }
      if (text[offset] !== ',') invalidJson();
      offset += 1;
    }
    invalidJson();
  }

  function scanString(): string {
    const start = offset;
    offset += 1;
    while (offset < text.length) {
      const character = text[offset];
      if (character === undefined) invalidJson();
      if (character === '"') {
        offset += 1;
        try {
          return JSON.parse(text.slice(start, offset)) as string;
        } catch {
          invalidJson();
        }
      }
      if (character === '\\') {
        offset += 1;
        if (offset >= text.length) invalidJson();
        if (text[offset] === 'u') {
          if (!/^[0-9a-fA-F]{4}$/.test(text.slice(offset + 1, offset + 5))) invalidJson();
          offset += 5;
        } else if (!/["\\/bfnrt]/.test(text[offset] ?? '')) {
          invalidJson();
        } else {
          offset += 1;
        }
        continue;
      }
      if (character.charCodeAt(0) < 0x20) invalidJson();
      offset += 1;
    }
    invalidJson();
  }

  function skipWhitespace(): void {
    while (text[offset] === ' ' || text[offset] === '\n' || text[offset] === '\r' || text[offset] === '\t') {
      offset += 1;
    }
  }

  function invalidJson(message = 'Manifest is not valid JSON'): never {
    throw new ManifestVerificationError('INVALID_JSON', message);
  }
}

function enforceManifestByteLimit(byteLength: number): void {
  if (byteLength > MAX_MANIFEST_BYTES) {
    throw new ManifestVerificationError(
      'MANIFEST_TOO_LARGE',
      `Manifest is ${byteLength} bytes; maximum is ${MAX_MANIFEST_BYTES}`,
    );
  }
}

function utf8ByteLength(value: string): number {
  return new TextEncoder().encode(value).byteLength;
}

function parseTimestamp(value: string, field: string): number {
  if (!RFC3339.test(value)) {
    throw new ManifestVerificationError('INVALID_TIME_RANGE', `${field} must be an RFC 3339 timestamp`);
  }
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed)) {
    throw new ManifestVerificationError('INVALID_TIME_RANGE', `${field} is invalid`);
  }
  return parsed;
}

function requiredString(record: Record<string, unknown>, key: string): string {
  const value = record[key];
  if (typeof value !== 'string' || value.length === 0 || containsUnsafeControl(value)) {
    throw new ManifestVerificationError('INVALID_MANIFEST', `${key} must be a non-empty safe string`);
  }
  return value;
}

function containsUnsafeControl(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

function boundedString(record: Record<string, unknown>, key: string, label: string): string {
  const value = requiredString(record, key);
  if (value.length > 512) {
    throw new ManifestVerificationError('INVALID_MANIFEST', `${label} is too long`);
  }
  return value;
}

function safeByteCount(record: Record<string, unknown>, key: string): number {
  const value = record[key];
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new ManifestVerificationError('INVALID_SIZE', `${key} must be a non-negative safe integer`);
  }
  return value;
}

function addSafeBytes(left: number, right: number): number {
  const result = left + right;
  if (!Number.isSafeInteger(result)) {
    throw new ManifestVerificationError('INVALID_SIZE', 'Declared byte sizes exceed the safe integer range');
  }
  return result;
}

function normalizeFingerprint(value: string): string {
  return value.trim().toLowerCase().replace(/^sha256:/, '');
}

function toHex(bytes: Uint8Array): string {
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

function bytesEqual(left: Uint8Array, right: Uint8Array): boolean {
  if (left.byteLength !== right.byteLength) return false;
  let difference = 0;
  for (let index = 0; index < left.byteLength; index += 1) difference |= left[index]! ^ right[index]!;
  return difference === 0;
}

function defineOwn(record: Record<string, unknown>, key: string, value: unknown): void {
  Object.defineProperty(record, key, { value, enumerable: true, writable: true, configurable: true });
}

function hasOwn(record: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(record, key);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
