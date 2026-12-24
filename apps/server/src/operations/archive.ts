/**
 * Backup archive: one age-encrypted stream holding a magic line, a length-prefixed JSON
 * manifest, and then the raw bytes of every listed entry in manifest order. There are no
 * per-entry headers, so an archive cannot name a path, type, or link that the validated
 * manifest does not list.
 */
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import type { FileHandle } from 'node:fs/promises';
import { Readable } from 'node:stream';

import { isTenantUuid } from '@mibbeacon/control-plane';
import { Decrypter, Encrypter } from 'age-encryption';

import { isSafeRelativePath } from '../workers/worker-checkpoint';
import { MaintenanceError } from './errors';

export const ARCHIVE_FORMAT = 'mibbeacon-backup';
export const ARCHIVE_FORMAT_VERSION = 1;
export const MASTER_KEY_ENTRY = 'keys/master.key';
export const CONTROL_DB_ENTRY = 'control/control.db';
export const CREDENTIALS_ENTRY = 'control/credentials.json';
export const tenantKeyEntry = (tenantId: string) => `keys/tenant/${tenantId}.key`;
export const tenantEntryPrefix = (tenantId: string) => `tenants/${tenantId}/`;

const MAGIC = Buffer.from('MIBBEACON-BACKUP\n');
const MAX_MANIFEST_BYTES = 16 * 1024 * 1024;
const MAX_ENTRIES = 500_000;
const SHA256 = /^[0-9a-f]{64}$/;

export interface ArchiveEntry {
  readonly name: string;
  readonly size: number;
  readonly sha256: string;
}

export interface ArchiveTenant {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly engineSchema: number;
  readonly volumeRevision: number;
}

export interface BackupManifest {
  readonly format: typeof ARCHIVE_FORMAT;
  readonly formatVersion: number;
  readonly appVersion: string;
  readonly createdAt: number;
  readonly mode: 'full' | 'tenant';
  readonly controlSchema: number;
  readonly engineSchema: number;
  readonly keyEnvelopeVersion: number;
  readonly tenants: readonly ArchiveTenant[];
  readonly entries: readonly ArchiveEntry[];
}

export interface ArchiveDigest {
  readonly bytes: number;
  readonly sha256: string;
}

/** Fails before any work is done when the recipient is missing or unusable. */
export function assertRecipients(recipients: readonly string[]): void {
  if (!recipients.length || recipients.some((value) => !value.trim()))
    throw new MaintenanceError(
      'INVALID_INPUT',
      'An age recipient is required (age1...). The appliance never invents or stores a backup password.',
    );
  const probe = new Encrypter();
  for (const recipient of recipients) {
    try {
      probe.addRecipient(recipient.trim());
    } catch {
      throw new MaintenanceError('INVALID_INPUT', 'The age recipient is not valid.');
    }
  }
}

export async function writeArchive(
  output: FileHandle,
  recipients: readonly string[],
  manifest: BackupManifest,
  contents: (entry: ArchiveEntry) => AsyncIterable<Uint8Array>,
  signal?: AbortSignal,
): Promise<ArchiveDigest> {
  assertRecipients(recipients);
  validateManifest(manifest);
  const encrypter = new Encrypter();
  for (const recipient of recipients) encrypter.addRecipient(recipient.trim());

  async function* plaintext(): AsyncGenerator<Uint8Array> {
    const header = Buffer.from(JSON.stringify(manifest));
    const length = Buffer.alloc(4);
    length.writeUInt32BE(header.byteLength);
    yield Buffer.concat([MAGIC, length, header]);
    for (const entry of manifest.entries) {
      const hash = createHash('sha256');
      let size = 0;
      for await (const chunk of contents(entry)) {
        throwIfAborted(signal);
        size += chunk.byteLength;
        if (size > entry.size) break;
        hash.update(chunk);
        // The cipher may hold a chunk after the producer reuses or clears its buffer.
        yield new Uint8Array(chunk);
      }
      if (size !== entry.size || hash.digest('hex') !== entry.sha256)
        throw new MaintenanceError(
          'FAILED',
          `The snapshot of ${entry.name} changed while it was being archived.`,
        );
    }
  }

  const encrypted = await encrypter.encrypt(
    ReadableStream.from(plaintext()) as ReadableStream<Uint8Array>,
  );
  const hash = createHash('sha256');
  let bytes = 0;
  for await (const chunk of encrypted as unknown as AsyncIterable<Uint8Array>) {
    throwIfAborted(signal);
    hash.update(chunk);
    bytes += chunk.byteLength;
    await output.writeFile(chunk);
  }
  return { bytes, sha256: hash.digest('hex') };
}

export interface ArchiveHandlers {
  manifest?(manifest: BackupManifest): void | Promise<void>;
  /** Unread content is still consumed and verified after the handler returns. */
  entry?(
    entry: ArchiveEntry,
    chunks: AsyncIterable<Buffer>,
    manifest: BackupManifest,
  ): void | Promise<void>;
}

/** Decrypts and verifies the whole archive; throws on the first inconsistency. */
export async function readArchive(
  filePath: string,
  identity: string,
  handlers: ArchiveHandlers = {},
  signal?: AbortSignal,
): Promise<BackupManifest> {
  const decrypter = new Decrypter();
  try {
    decrypter.addIdentity(identity.trim());
  } catch {
    throw new MaintenanceError('WRONG_KEY', 'The age identity is not valid.');
  }
  const file = createReadStream(filePath);
  try {
    await new Promise<void>((resolve, reject) => {
      file.once('open', () => resolve());
      file.once('error', () =>
        reject(new MaintenanceError('NOT_FOUND', 'The backup archive cannot be read.')),
      );
    });
    let reader: ByteReader;
    try {
      const plain = await decrypter.decrypt(Readable.toWeb(file) as ReadableStream<Uint8Array>);
      reader = new ByteReader((plain as ReadableStream<Uint8Array>).getReader());
    } catch (error) {
      throw decryptionError(error);
    }
    const prefix = await reader.exact(MAGIC.byteLength + 4);
    if (!prefix.subarray(0, MAGIC.byteLength).equals(MAGIC))
      throw new MaintenanceError('CORRUPT', 'This is not a MIB Beacon backup archive.');
    const length = prefix.readUInt32BE(MAGIC.byteLength);
    if (length > MAX_MANIFEST_BYTES)
      throw new MaintenanceError('CORRUPT', 'The backup manifest is too large.');
    let manifest: BackupManifest;
    try {
      manifest = JSON.parse((await reader.exact(length)).toString('utf8')) as BackupManifest;
    } catch (error) {
      if (error instanceof MaintenanceError) throw error;
      throw new MaintenanceError('CORRUPT', 'The backup manifest is not valid JSON.');
    }
    validateManifest(manifest);
    await handlers.manifest?.(manifest);
    for (const entry of manifest.entries) {
      throwIfAborted(signal);
      const hash = createHash('sha256');
      let remaining = entry.size;
      let verified = false;
      const next = async (): Promise<IteratorResult<Buffer>> => {
        if (remaining > 0) {
          const chunk = await reader.some(remaining);
          remaining -= chunk.byteLength;
          hash.update(chunk);
          return { done: false, value: chunk };
        }
        if (!verified) {
          if (hash.digest('hex') !== entry.sha256)
            throw new MaintenanceError('CORRUPT', `The backup entry ${entry.name} is damaged.`);
          verified = true;
        }
        return { done: true, value: undefined };
      };
      // No return(): a handler that stops early must not end verification.
      const chunks: AsyncIterable<Buffer> = { [Symbol.asyncIterator]: () => ({ next }) };
      await handlers.entry?.(entry, chunks, manifest);
      while (!(await next()).done);
    }
    await reader.end();
    return manifest;
  } finally {
    file.destroy();
  }
}

export function validateManifest(value: unknown): asserts value is BackupManifest {
  const fail = (message: string): never => {
    throw new MaintenanceError('CORRUPT', message);
  };
  if (!isExact(value, MANIFEST_KEYS) || value.format !== ARCHIVE_FORMAT)
    return fail('The backup manifest has an unknown format.');
  if (value.formatVersion !== ARCHIVE_FORMAT_VERSION)
    throw new MaintenanceError(
      'UNSUPPORTED',
      'The backup format is from a newer release of MIB Beacon.',
    );
  const { mode, tenants, entries } = value;
  if (
    (mode !== 'full' && mode !== 'tenant') ||
    typeof value.appVersion !== 'string' ||
    ![value.createdAt, value.controlSchema, value.engineSchema, value.keyEnvelopeVersion].every(
      isCount,
    ) ||
    !Array.isArray(tenants) ||
    !Array.isArray(entries) ||
    entries.length > MAX_ENTRIES ||
    (mode === 'tenant' && tenants.length !== 1)
  )
    return fail('The backup manifest is incomplete.');
  const ids = new Set<string>();
  for (const tenant of tenants as unknown[]) {
    if (
      !isExact(tenant, TENANT_KEYS) ||
      !isTenantUuid(tenant.id) ||
      tenant.id !== tenant.id.toLowerCase() ||
      ids.has(tenant.id) ||
      typeof tenant.slug !== 'string' ||
      typeof tenant.name !== 'string' ||
      !isCount(tenant.engineSchema) ||
      !isCount(tenant.volumeRevision)
    )
      return fail('The backup manifest lists an invalid tenant.');
    ids.add(tenant.id);
  }
  const names = new Set<string>();
  for (const entry of entries as unknown[]) {
    if (
      !isExact(entry, ENTRY_KEYS) ||
      typeof entry.name !== 'string' ||
      !isCount(entry.size) ||
      typeof entry.sha256 !== 'string' ||
      !SHA256.test(entry.sha256)
    )
      return fail('The backup manifest lists an invalid entry.');
    if (names.has(entry.name) || !isAllowedEntry(entry.name, entry.size, mode, ids))
      return fail('The backup contains an entry that is not allowed.');
    names.add(entry.name);
  }
}

const MANIFEST_KEYS = [
  'format',
  'formatVersion',
  'appVersion',
  'createdAt',
  'mode',
  'controlSchema',
  'engineSchema',
  'keyEnvelopeVersion',
  'tenants',
  'entries',
];
const TENANT_KEYS = ['id', 'slug', 'name', 'engineSchema', 'volumeRevision'];
const ENTRY_KEYS = ['name', 'size', 'sha256'];

/** A tenant backup never holds the master key, the control database, or another tenant. */
function isAllowedEntry(
  name: string,
  size: number,
  mode: 'full' | 'tenant',
  tenants: ReadonlySet<string>,
): boolean {
  if (name === MASTER_KEY_ENTRY) return mode === 'full' && size === 32;
  if (name === CONTROL_DB_ENTRY || name === CREDENTIALS_ENTRY) return mode === 'full';
  const key = name.match(/^keys\/tenant\/([0-9a-f-]{36})\.key$/);
  if (key) return mode === 'tenant' && size === 32 && tenants.has(key[1]!);
  const file = name.match(/^tenants\/([0-9a-f-]{36})\/(.+)$/s);
  if (!file || !tenants.has(file[1]!) || !isSafeRelativePath(file[2])) return false;
  const first = file[2].split('/')[0];
  return first !== 'tmp' && first !== 'cache';
}

function isExact(value: unknown, keys: readonly string[]): value is Record<string, unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    Object.keys(value).length === keys.length &&
    keys.every((key) => key in value)
  );
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

export function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw new MaintenanceError('CANCELLED', 'The operation was cancelled.');
}

function decryptionError(error: unknown): MaintenanceError {
  if (error instanceof MaintenanceError) return error;
  if (error instanceof Error && /no identity matched/i.test(error.message))
    return new MaintenanceError('WRONG_KEY', 'This age identity cannot decrypt the backup.');
  return new MaintenanceError(
    'CORRUPT',
    'The backup archive is truncated, damaged, or has been altered.',
  );
}

class ByteReader {
  private buffer: Buffer = Buffer.alloc(0);

  constructor(private readonly reader: ReadableStreamDefaultReader<Uint8Array>) {}

  private async fill(): Promise<boolean> {
    try {
      while (!this.buffer.byteLength) {
        const { done, value } = await this.reader.read();
        if (done) return false;
        this.buffer = Buffer.from(value.buffer, value.byteOffset, value.byteLength);
      }
      return true;
    } catch (error) {
      throw decryptionError(error);
    }
  }

  /** At least one byte and at most `limit`. */
  async some(limit: number): Promise<Buffer> {
    if (!(await this.fill()))
      throw new MaintenanceError('CORRUPT', 'The backup archive ends unexpectedly.');
    const chunk = this.buffer.subarray(0, limit);
    this.buffer = this.buffer.subarray(chunk.byteLength);
    return chunk;
  }

  async exact(length: number): Promise<Buffer> {
    const parts: Buffer[] = [];
    for (let remaining = length; remaining > 0;) {
      const part = await this.some(remaining);
      parts.push(part);
      remaining -= part.byteLength;
    }
    return Buffer.concat(parts);
  }

  async end(): Promise<void> {
    if (await this.fill())
      throw new MaintenanceError('CORRUPT', 'The backup archive has unexpected trailing data.');
  }
}
