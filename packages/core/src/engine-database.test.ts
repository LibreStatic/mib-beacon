import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { createNodeTransport, nodeStorageFactory } from '@mibbeacon/transport/node';
import { afterEach, describe, expect, it } from 'vitest';

import { runMigrations } from './db/migrate';
import { createEngine } from './engine';

const directories: string[] = [];
afterEach(async () => {
  for (const directory of directories.splice(0))
    await rm(directory, { recursive: true, force: true });
});

async function dataDirectory() {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'mib-engine-db-'));
  directories.push(directory);
  return directory;
}

const open = (dataDir: string) =>
  createEngine(createNodeTransport({ host: 'desktop-embedded', dataDir }));

describe('a database that cannot be opened', () => {
  it('is reported and left as it is, not replaced by an empty one', async () => {
    const dataDir = await dataDirectory();
    const file = path.join(dataDir, 'mibbeacon.db');
    const damaged = Buffer.from('this is not a database'.repeat(200));
    await writeFile(file, damaged);
    expect(() => open(dataDir)).toThrow(/could not be opened/);
    expect((await readFile(file)).equals(damaged)).toBe(true);
  });

  it('includes a failed migration', async () => {
    const dataDir = await dataDirectory();
    const db = nodeStorageFactory.open(path.join(dataDir, 'mibbeacon.db'));
    runMigrations(db);
    // The tables stay, so running the last migrations again fails.
    db.run('DELETE FROM schema_migrations WHERE id >= 21');
    db.close();
    expect(() => open(dataDir)).toThrow(/could not be opened/);
  });
});
