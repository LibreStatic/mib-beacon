/**
 * Worker-owned side of backup and restore. Only the tenant worker touches tenant files:
 * it takes a consistent snapshot inside its own volume and streams it in bounded chunks,
 * or fills an empty staging volume from chunks sent by the control plane.
 */
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { copyFile, lstat, mkdir, open, readdir, rename, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { MIGRATIONS } from '@mibbeacon/core';

export const TENANT_ENGINE_SCHEMA_VERSION = Math.max(...MIGRATIONS.map((item) => item.id));
export const MAINTENANCE_CHUNK_BYTES = 512 * 1024;

const TMP = 'tmp';
const SNAPSHOT_DIR = path.join(TMP, 'snapshot');
const RESTORE_DIR = path.join(TMP, 'restore');
const SKIPPED_DIRECTORIES = new Set([TMP, 'cache', 'lost+found']);
const SQLITE_SIDECAR = /\.db-(?:wal|shm|journal)$/;
const MAX_FILES = 100_000;
const MAX_DEPTH = 16;

export interface TenantFile {
  readonly path: string;
  readonly size: number;
  readonly sha256: string;
}

export interface TenantSnapshot {
  readonly files: readonly TenantFile[];
  readonly engineSchema: number;
  /** Symlinks, sockets, and other non-regular entries are never followed or archived. */
  readonly skipped: number;
}

/** Relative POSIX path that cannot leave its root. */
export function isSafeRelativePath(value: unknown): value is string {
  if (typeof value !== 'string' || value.length === 0 || value.length > 1024) return false;
  if (value.includes('\0') || value.includes('\\') || value.startsWith('/')) return false;
  const parts = value.split('/');
  return (
    parts.length <= MAX_DEPTH &&
    parts.every((part) => part !== '' && part !== '.' && part !== '..' && part.length <= 255)
  );
}

/** Schema version recorded in a tenant database; 0 when there is none yet. Never migrates. */
export function readEngineSchema(databasePath: string): number {
  let db: DatabaseSync;
  try {
    db = new DatabaseSync(databasePath, { readOnly: true });
  } catch {
    return 0;
  }
  try {
    const table = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'schema_migrations'")
      .get();
    if (!table) return 0;
    const row = db.prepare('SELECT MAX(id) AS id FROM schema_migrations').get() as { id?: number };
    return Number(row.id ?? 0);
  } finally {
    db.close();
  }
}

export function assertSupportedEngineSchema(databasePath: string): void {
  const version = readEngineSchema(databasePath);
  if (version > TENANT_ENGINE_SCHEMA_VERSION)
    throw new Error(
      `The tenant database uses schema ${version}, newer than this release supports (${TENANT_ENGINE_SCHEMA_VERSION}).`,
    );
}

/** Writes a transactionally consistent copy of a live SQLite database. */
export function snapshotDatabase(source: string, destination: string): void {
  const db = new DatabaseSync(source);
  try {
    db.exec('PRAGMA busy_timeout = 10000;');
    db.prepare('VACUUM INTO ?').run(destination);
  } finally {
    db.close();
  }
}

export function assertDatabaseIntegrity(databasePath: string): void {
  const db = new DatabaseSync(databasePath, { readOnly: true });
  try {
    const row = db.prepare('PRAGMA integrity_check').get() as { integrity_check?: string };
    if (row.integrity_check !== 'ok') throw new Error('Database integrity check failed.');
  } finally {
    db.close();
  }
}

export async function hashFile(filePath: string): Promise<{ size: number; sha256: string }> {
  const hash = createHash('sha256');
  let size = 0;
  for await (const chunk of createReadStream(filePath)) {
    hash.update(chunk as Buffer);
    size += (chunk as Buffer).byteLength;
  }
  return { size, sha256: hash.digest('hex') };
}

/**
 * Copies every durable tenant file into the volume's own tmp directory. The caller must
 * have stopped engine requests, so databases and credential files agree with each other.
 */
export async function createTenantSnapshot(root: string): Promise<TenantSnapshot> {
  const target = path.join(root, SNAPSHOT_DIR);
  await rm(target, { recursive: true, force: true });
  await mkdir(target, { recursive: true, mode: 0o700 });
  const files: TenantFile[] = [];
  let skipped = 0;
  const walk = async (relative: string, depth: number): Promise<void> => {
    const entries = await readdir(path.join(root, relative), { withFileTypes: true });
    entries.sort((left, right) => (left.name < right.name ? -1 : left.name > right.name ? 1 : 0));
    for (const entry of entries) {
      const name = relative ? `${relative}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (!relative && SKIPPED_DIRECTORIES.has(entry.name)) continue;
        if (depth >= MAX_DEPTH - 1) skipped += 1;
        else await walk(name, depth + 1);
        continue;
      }
      if (SQLITE_SIDECAR.test(entry.name)) continue;
      if (!entry.isFile() || !isSafeRelativePath(name)) {
        skipped += 1;
        continue;
      }
      if (files.length >= MAX_FILES) throw new Error('The tenant volume holds too many files.');
      const copy = path.join(target, name);
      await mkdir(path.dirname(copy), { recursive: true, mode: 0o700 });
      if (name.endsWith('.db') && (await isSqlite(path.join(root, name))))
        snapshotDatabase(path.join(root, name), copy);
      else await copyFile(path.join(root, name), copy);
      files.push({ path: name, ...(await hashFile(copy)) });
    }
  };
  await walk('', 0);
  return { files, engineSchema: readEngineSchema(path.join(root, 'mibbeacon.db')), skipped };
}

export async function readSnapshotChunk(
  root: string,
  relative: unknown,
  offset: unknown,
): Promise<{ data: string; done: boolean }> {
  if (!isSafeRelativePath(relative) || !Number.isSafeInteger(offset) || (offset as number) < 0)
    throw new Error('Invalid snapshot read request.');
  const filePath = path.join(root, SNAPSHOT_DIR, relative);
  await assertNoSymlinkBelow(root, path.join(SNAPSHOT_DIR, relative));
  const info = await lstat(filePath);
  if (!info.isFile()) throw new Error('Invalid snapshot read request.');
  const handle = await open(filePath, 'r');
  try {
    const buffer = Buffer.alloc(MAINTENANCE_CHUNK_BYTES);
    const { bytesRead } = await handle.read(buffer, 0, buffer.byteLength, offset as number);
    return {
      data: buffer.subarray(0, bytesRead).toString('base64'),
      done: (offset as number) + bytesRead >= info.size,
    };
  } finally {
    await handle.close();
  }
}

export async function releaseTenantSnapshot(root: string): Promise<void> {
  await rm(path.join(root, SNAPSHOT_DIR), { recursive: true, force: true });
}

/** True when any file below `target` has content. */
async function holdsData(target: string): Promise<boolean> {
  const info = await lstat(target);
  if (!info.isDirectory()) return info.size > 0;
  for (const name of await readdir(target))
    if (await holdsData(path.join(target, name))) return true;
  return false;
}

/**
 * Prepares a staging volume. Only a new volume is accepted: one with content belongs to
 * someone. The engine must be closed and stays closed.
 */
export async function beginTenantRestore(root: string): Promise<void> {
  const names = (await readdir(root)).filter((name) => name !== 'lost+found');
  for (const name of names)
    if (await holdsData(path.join(root, name)))
      throw new Error('This tenant volume already holds data.');
  for (const name of names) await rm(path.join(root, name), { recursive: true, force: true });
  await mkdir(path.join(root, RESTORE_DIR), { recursive: true, mode: 0o700 });
}

export async function writeTenantRestoreChunk(
  root: string,
  relative: unknown,
  offset: unknown,
  data: unknown,
): Promise<void> {
  if (
    !isSafeRelativePath(relative) ||
    !Number.isSafeInteger(offset) ||
    (offset as number) < 0 ||
    typeof data !== 'string'
  )
    throw new Error('Invalid restore write request.');
  const filePath = path.join(root, RESTORE_DIR, relative);
  await assertNoSymlinkBelow(root, path.join(RESTORE_DIR, relative));
  await mkdir(path.dirname(filePath), { recursive: true, mode: 0o700 });
  // 'wx' refuses anything already there, including a planted symlink.
  const handle = await open(filePath, offset === 0 ? 'wx' : 'r+', 0o600);
  try {
    const info = await handle.stat();
    if (info.size !== offset) throw new Error('Restore chunks arrived out of order.');
    const buffer = Buffer.from(data, 'base64');
    await handle.write(buffer, 0, buffer.byteLength, offset as number);
  } finally {
    await handle.close();
  }
}

/** Verifies everything that was written, then moves it into place. */
export async function commitTenantRestore(root: string, expected: unknown): Promise<void> {
  if (!Array.isArray(expected)) throw new Error('Invalid restore file list.');
  const staged = path.join(root, RESTORE_DIR);
  for (const file of expected as TenantFile[]) {
    if (!isSafeRelativePath(file?.path)) throw new Error('Invalid restore file list.');
    const filePath = path.join(staged, file.path);
    await assertNoSymlinkBelow(root, path.join(RESTORE_DIR, file.path));
    // An empty file receives no chunks.
    if (file.size === 0) {
      await mkdir(path.dirname(filePath), { recursive: true, mode: 0o700 });
      await (await open(filePath, 'a', 0o600)).close();
    }
    const actual = await hashFile(filePath);
    if (actual.size !== file.size || actual.sha256 !== file.sha256)
      throw new Error('A restored file does not match the backup.');
    if (file.path.endsWith('.db') && (await isSqlite(filePath))) {
      assertDatabaseIntegrity(filePath);
      assertSupportedEngineSchema(filePath);
    }
  }
  for (const file of expected as TenantFile[]) {
    const destination = path.join(root, file.path);
    await mkdir(path.dirname(destination), { recursive: true, mode: 0o700 });
    await rename(path.join(staged, file.path), destination);
  }
  await rm(staged, { recursive: true, force: true });
}

async function assertNoSymlinkBelow(root: string, relative: string): Promise<void> {
  let current = root;
  for (const part of relative.split(path.sep)) {
    current = path.join(current, part);
    try {
      if ((await lstat(current)).isSymbolicLink())
        throw new Error('Tenant paths must not contain symlinks.');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
      throw error;
    }
  }
}

async function isSqlite(filePath: string): Promise<boolean> {
  if ((await stat(filePath)).size < 16) return false;
  const handle = await open(filePath, 'r');
  try {
    const header = Buffer.alloc(16);
    await handle.read(header, 0, 16, 0);
    return header.toString('latin1') === 'SQLite format 3\0';
  } finally {
    await handle.close();
  }
}
