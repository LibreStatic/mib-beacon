import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createPublicKey,
  diffieHellman,
  generateKeyPairSync,
  hkdfSync,
  randomBytes,
  type KeyObject,
} from 'node:crypto';
import type { WorkerBootstrapMessage } from './protocol';

export const WORKER_HANDSHAKE_VERSION = 1 as const;
export const WORKER_HANDSHAKE_KEY_BYTES = 32;
const NONCE_BYTES = 12;
const AUTH_TAG_BYTES = 16;
const CHALLENGE_BYTES = 24;
const TENANT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const BASE64URL = /^[A-Za-z0-9_-]+$/;

export interface WorkerHandshakeSession {
  readonly tenantId: string;
  readonly generation: number;
  readonly challenge: string;
  /** Public key is safe to send over the private IPC bootstrap channel. */
  readonly workerPublicKey: string;
  /** Private key never leaves this process and is not JSON serializable. */
  readonly workerPrivateKey: KeyObject;
}

/** Public subset safe for the supervisor to receive over the private socket. */
export type WorkerHandshakePublicContext = Pick<
  WorkerHandshakeSession,
  'tenantId' | 'generation' | 'challenge' | 'workerPublicKey'
>;

interface WorkerKeyEnvelope {
  readonly version: typeof WORKER_HANDSHAKE_VERSION;
  readonly algorithm: 'x25519-aes-256-gcm';
  readonly tenantId: string;
  readonly generation: number;
  readonly challenge: string;
  readonly supervisorPublicKey: string;
  readonly nonce: string;
  readonly ciphertext: string;
  readonly authTag: string;
}

export class WorkerHandshakeError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'WorkerHandshakeError';
  }
}

/** Creates the worker-held ephemeral key and one-use challenge. */
export function createWorkerHandshakeSession(input: {
  tenantId: string;
  generation: number;
  challenge?: string;
}): WorkerHandshakeSession {
  validateContext(input.tenantId, input.generation);
  const challenge = input.challenge ?? randomBytes(CHALLENGE_BYTES).toString('base64url');
  validateChallenge(challenge);
  const { publicKey: workerPublicKey, privateKey: workerPrivateKey } =
    generateKeyPairSync('x25519');
  return {
    tenantId: input.tenantId.toLowerCase(),
    generation: input.generation,
    challenge,
    workerPublicKey: exportPublicKey(workerPublicKey),
    workerPrivateKey,
  };
}

/** Seals a caller-owned tenant key for the worker's ephemeral public key. */
export function createWorkerBootstrap(
  session: WorkerHandshakePublicContext,
  tenantKey: Uint8Array,
): WorkerBootstrapMessage {
  validatePublicContext(session);
  const key = copyTenantKey(tenantKey);
  const supervisor = generateKeyPairSync('x25519');
  const shared = diffieHellman({
    privateKey: supervisor.privateKey,
    publicKey: importPublicKey(session.workerPublicKey),
  });
  const encryptionKey = deriveEncryptionKey(shared, session);
  const nonce = randomBytes(NONCE_BYTES);
  try {
    const cipher = createCipheriv('aes-256-gcm', encryptionKey, nonce);
    cipher.setAAD(aad(session));
    const ciphertext = Buffer.concat([cipher.update(key), cipher.final()]);
    const envelope: WorkerKeyEnvelope = {
      version: WORKER_HANDSHAKE_VERSION,
      algorithm: 'x25519-aes-256-gcm',
      tenantId: session.tenantId,
      generation: session.generation,
      challenge: session.challenge,
      supervisorPublicKey: exportPublicKey(supervisor.publicKey),
      nonce: nonce.toString('base64url'),
      ciphertext: ciphertext.toString('base64url'),
      authTag: cipher.getAuthTag().toString('base64url'),
    };
    return {
      protocolVersion: 1,
      type: 'bootstrap',
      tenantId: session.tenantId,
      generation: session.generation,
      challenge: session.challenge,
      keyEnvelope: JSON.stringify(envelope),
    };
  } finally {
    key.fill(0);
    shared.fill(0);
    encryptionKey.fill(0);
    nonce.fill(0);
  }
}

/** Opens the bootstrap payload in the worker and returns a caller-owned key buffer. */
export function openWorkerBootstrap(
  session: WorkerHandshakeSession,
  message: WorkerBootstrapMessage,
): Buffer {
  validateSession(session);
  if (
    message.tenantId.toLowerCase() !== session.tenantId ||
    message.generation !== session.generation ||
    message.challenge !== session.challenge
  ) {
    throw new WorkerHandshakeError(
      'CONTEXT_MISMATCH',
      'Worker bootstrap context does not match the handshake session.',
    );
  }
  const envelope = parseEnvelope(message.keyEnvelope);
  if (
    envelope.tenantId !== session.tenantId ||
    envelope.generation !== session.generation ||
    envelope.challenge !== session.challenge
  ) {
    throw new WorkerHandshakeError(
      'CONTEXT_MISMATCH',
      'Worker key envelope context does not match the handshake session.',
    );
  }
  const supervisorPublicKey = importPublicKey(envelope.supervisorPublicKey);
  const shared = diffieHellman({
    privateKey: session.workerPrivateKey,
    publicKey: supervisorPublicKey,
  });
  const encryptionKey = deriveEncryptionKey(shared, session);
  const nonce = decode(envelope.nonce, NONCE_BYTES, 'nonce');
  const ciphertext = decode(envelope.ciphertext, WORKER_HANDSHAKE_KEY_BYTES, 'ciphertext');
  const authTag = decode(envelope.authTag, AUTH_TAG_BYTES, 'auth tag');
  try {
    const decipher = createDecipheriv('aes-256-gcm', encryptionKey, nonce);
    decipher.setAAD(aad(session));
    decipher.setAuthTag(authTag);
    const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    if (plaintext.byteLength !== WORKER_HANDSHAKE_KEY_BYTES) {
      plaintext.fill(0);
      throw new WorkerHandshakeError('INVALID_KEY', 'Worker bootstrap key has an invalid length.');
    }
    return plaintext;
  } catch (error) {
    if (error instanceof WorkerHandshakeError) throw error;
    throw new WorkerHandshakeError(
      'AUTHENTICATION_FAILED',
      'Worker bootstrap authentication failed.',
    );
  } finally {
    shared.fill(0);
    encryptionKey.fill(0);
    nonce.fill(0);
    ciphertext.fill(0);
    authTag.fill(0);
  }
}

function validateSession(session: WorkerHandshakeSession): void {
  validatePublicContext(session);
  if (!session.workerPrivateKey || session.workerPrivateKey.asymmetricKeyType !== 'x25519')
    throw new WorkerHandshakeError('INVALID_PRIVATE_KEY', 'Worker private key is invalid.');
  importPublicKey(session.workerPublicKey);
}

function validatePublicContext(session: WorkerHandshakePublicContext): void {
  validateContext(session.tenantId, session.generation);
  validateChallenge(session.challenge);
  if (!BASE64URL.test(session.workerPublicKey))
    throw new WorkerHandshakeError('INVALID_PUBLIC_KEY', 'Worker public key is invalid.');
  importPublicKey(session.workerPublicKey);
}

function validateContext(tenantId: string, generation: number): void {
  if (!TENANT_ID.test(tenantId) || tenantId !== tenantId.toLowerCase())
    throw new WorkerHandshakeError('INVALID_CONTEXT', 'Worker handshake tenant ID is invalid.');
  if (!Number.isSafeInteger(generation) || generation <= 0)
    throw new WorkerHandshakeError('INVALID_CONTEXT', 'Worker handshake generation is invalid.');
}

function validateChallenge(challenge: string): void {
  if (!BASE64URL.test(challenge) || Buffer.from(challenge, 'base64url').byteLength < 16)
    throw new WorkerHandshakeError('INVALID_CHALLENGE', 'Worker handshake challenge is invalid.');
}

function copyTenantKey(value: Uint8Array): Buffer {
  if (!(value instanceof Uint8Array) || value.byteLength !== WORKER_HANDSHAKE_KEY_BYTES)
    throw new WorkerHandshakeError('INVALID_KEY', 'Tenant key must be exactly 32 bytes.');
  return Buffer.from(value);
}

function deriveEncryptionKey(shared: Buffer, session: WorkerHandshakePublicContext): Buffer {
  return Buffer.from(
    hkdfSync(
      'sha256',
      shared,
      createHash('sha256').update(`mibbeacon-worker-salt:${session.tenantId}`).digest(),
      Buffer.from(`mibbeacon-worker-key:${session.generation}\0${session.challenge}`),
      WORKER_HANDSHAKE_KEY_BYTES,
    ),
  );
}

function aad(session: WorkerHandshakePublicContext): Buffer {
  return Buffer.from(
    `mibbeacon-worker-bootstrap\0${session.tenantId}\0${session.generation}\0${session.challenge}`,
  );
}

function exportPublicKey(key: KeyObject): string {
  return key.export({ type: 'spki', format: 'der' }).toString('base64url');
}

function importPublicKey(value: string): KeyObject {
  try {
    const key = createPublicKey({
      key: Buffer.from(value, 'base64url'),
      type: 'spki',
      format: 'der',
    });
    if (key.asymmetricKeyType !== 'x25519') throw new Error('wrong key type');
    return key;
  } catch {
    throw new WorkerHandshakeError('INVALID_PUBLIC_KEY', 'Worker handshake public key is invalid.');
  }
}

function parseEnvelope(value: string): WorkerKeyEnvelope {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    throw new WorkerHandshakeError('INVALID_ENVELOPE', 'Worker key envelope is invalid.');
  }
  if (
    !isRecord(parsed) ||
    parsed.version !== WORKER_HANDSHAKE_VERSION ||
    parsed.algorithm !== 'x25519-aes-256-gcm' ||
    typeof parsed.tenantId !== 'string' ||
    typeof parsed.generation !== 'number' ||
    typeof parsed.challenge !== 'string' ||
    typeof parsed.supervisorPublicKey !== 'string' ||
    typeof parsed.nonce !== 'string' ||
    typeof parsed.ciphertext !== 'string' ||
    typeof parsed.authTag !== 'string'
  ) {
    throw new WorkerHandshakeError(
      'INVALID_ENVELOPE',
      'Worker key envelope has an unsupported format.',
    );
  }
  const fields = [
    'algorithm',
    'authTag',
    'challenge',
    'ciphertext',
    'generation',
    'nonce',
    'supervisorPublicKey',
    'tenantId',
    'version',
  ];
  if (Object.keys(parsed).sort().join(',') !== fields.join(','))
    throw new WorkerHandshakeError(
      'INVALID_ENVELOPE',
      'Worker key envelope contains unsupported fields.',
    );
  if (
    !TENANT_ID.test(parsed.tenantId) ||
    parsed.tenantId !== parsed.tenantId.toLowerCase() ||
    !Number.isSafeInteger(parsed.generation) ||
    parsed.generation <= 0
  )
    throw new WorkerHandshakeError('INVALID_ENVELOPE', 'Worker key envelope context is invalid.');
  validateChallenge(parsed.challenge);
  decode(parsed.nonce, NONCE_BYTES, 'nonce');
  decode(parsed.ciphertext, WORKER_HANDSHAKE_KEY_BYTES, 'ciphertext');
  decode(parsed.authTag, AUTH_TAG_BYTES, 'auth tag');
  importPublicKey(parsed.supervisorPublicKey);
  return parsed as unknown as WorkerKeyEnvelope;
}

function decode(value: string, expectedBytes: number, label: string): Buffer {
  if (!BASE64URL.test(value))
    throw new WorkerHandshakeError('INVALID_ENVELOPE', `Worker key envelope ${label} is invalid.`);
  const decoded = Buffer.from(value, 'base64url');
  if (decoded.byteLength !== expectedBytes || decoded.toString('base64url') !== value)
    throw new WorkerHandshakeError(
      'INVALID_ENVELOPE',
      `Worker key envelope ${label} has an invalid length.`,
    );
  return decoded;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
