/**
 * The switch and the cleanup are interrupted at every step, by a crash and by I/O errors;
 * a restart must end in the old state or the new one, never in a mix.
 */
import { existsSync } from 'node:fs';
import { link, mkdir, mkdtemp, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { afterEach, describe, expect, it } from 'vitest';

import { CURRENT_STAMP, readStamp, writeStamp, writeVolumeRevision } from './installation';
import {
  activate,
  cleanupRollbackTargets,
  readHistory,
  recoverSwitch,
  rollbackSwitch,
  type SwitchStep,
} from './switch';
import type { TenantDataHost } from './tenant-host';

const directories: string[] = [];
afterEach(async () => {
  for (const directory of directories.splice(0))
    await rm(directory, { recursive: true, force: true });
});

const OLD_STAMP = { appVersion: '0.0.1', controlSchema: 1, engineSchema: 1 };

function control(file: string, label: string, revision: number) {
  const db = new DatabaseSync(file);
  db.exec('CREATE TABLE tenants (id TEXT PRIMARY KEY); CREATE TABLE state (label TEXT);');
  db.prepare('INSERT INTO tenants VALUES (?)').run('tenant');
  db.prepare('INSERT INTO state VALUES (?)').run(label);
  db.close();
  writeVolumeRevision(file, 'tenant', revision);
}

async function fixture() {
  const dataDir = await mkdtemp(path.join(os.tmpdir(), 'mib-switch-'));
  directories.push(dataDir);
  await mkdir(path.join(dataDir, 'maintenance'));
  control(path.join(dataDir, 'control.db'), 'old', 0);
  await writeFile(path.join(dataDir, 'credentials.json'), 'old');
  await writeStamp(dataDir, OLD_STAMP);
  const next = path.join(dataDir, 'maintenance', 'next-control.db');
  const credentials = path.join(dataDir, 'maintenance', 'next-credentials.json');
  control(next, 'new', 1);
  await writeFile(credentials, 'new');
  const input = {
    dataDir,
    reason: 'test',
    control: next,
    credentials,
    stamp: CURRENT_STAMP,
  };
  return { dataDir, input };
}

async function interrupted() {
  const { dataDir, input } = await fixture();
  await expect(
    activate({
      ...input,
      onStep: (step) => {
        if (step === 'committed') throw new Error('crash');
      },
    }),
  ).rejects.toThrow('committed but not finished');
  return dataDir;
}

/** What a release without the journal did before moving the files into place. */
async function unjournaled(dataDir: string) {
  const record = {
    id: 'older',
    createdAt: 0,
    reason: 'restore of full backup',
    control: 'control.db.rollback-older',
    credentials: 'credentials.json.rollback-older',
    stamp: OLD_STAMP,
  };
  await link(path.join(dataDir, 'control.db'), path.join(dataDir, record.control));
  await link(path.join(dataDir, 'credentials.json'), path.join(dataDir, record.credentials));
  await writeFile(path.join(dataDir, 'maintenance', 'history.json'), JSON.stringify([record]));
}

describe('a switch that another release left behind', () => {
  it('does not overwrite what a previous release changed after the interruption', async () => {
    const dataDir = await interrupted();
    const database = path.join(dataDir, 'control.db');
    const db = new DatabaseSync(database);
    db.exec("UPDATE state SET label = 'changed'");
    db.close();
    await expect(recoverSwitch(dataDir)).rejects.toMatchObject({ code: 'CONFLICT' });
    const after = new DatabaseSync(database);
    expect(after.prepare('SELECT label FROM state').get()).toEqual({ label: 'changed' });
    after.close();
    expect(await readFile(path.join(dataDir, 'credentials.json'), 'utf8')).toBe('old');
  });

  it('does not finish over a write-ahead log', async () => {
    const dataDir = await interrupted();
    await writeFile(path.join(dataDir, 'control.db-wal'), 'left by a killed server');
    await expect(recoverSwitch(dataDir)).rejects.toThrow('control.db changed');
  });

  it('discards a switch that stopped before it moved anything', async () => {
    const { dataDir } = await fixture();
    await unjournaled(dataDir);
    await recoverSwitch(dataDir);
    expect(await readHistory(dataDir)).toEqual([]);
    expect(await readFile(path.join(dataDir, 'credentials.json'), 'utf8')).toBe('old');
    expect((await readdir(dataDir)).filter((name) => name.includes('.rollback-'))).toEqual([]);
  });

  it('refuses a switch that replaced the credentials but not the database', async () => {
    const { dataDir, input } = await fixture();
    await unjournaled(dataDir);
    await rename(input.credentials, path.join(dataDir, 'credentials.json'));
    await expect(recoverSwitch(dataDir)).rejects.toThrow('credentials.json was replaced');
    expect(await readHistory(dataDir)).toHaveLength(1);
  });
});

/** Which state the data directory is in; a mix of the two fails. */
async function stateOf(dataDir: string): Promise<'old' | 'new'> {
  const db = new DatabaseSync(path.join(dataDir, 'control.db'));
  const { label } = db.prepare('SELECT label FROM state').get() as { label: 'old' | 'new' };
  db.close();
  expect(await readFile(path.join(dataDir, 'credentials.json'), 'utf8')).toBe(label);
  expect(readStamp(dataDir)).toEqual(label === 'old' ? OLD_STAMP : CURRENT_STAMP);
  expect(await readHistory(dataDir)).toHaveLength(label === 'old' ? 0 : 1);
  const left = await readdir(path.join(dataDir, 'maintenance'));
  expect(left.filter((name) => name.startsWith('switch'))).toEqual([]);
  return label;
}

const steps: [SwitchStep, 'old' | 'new'][] = [
  ['linked', 'old'],
  ['recorded', 'old'],
  ['committed', 'new'],
  ['credentials', 'new'],
  ['control', 'new'],
  ['stamp', 'new'],
  ['history', 'new'],
];

describe('the journaled switch', () => {
  it.each(steps)('a crash at "%s" ends in the %s state', async (step, expected) => {
    const { dataDir, input } = await fixture();
    let committed = false;
    await expect(
      activate({
        ...input,
        onCommit: () => (committed = true),
        onStep: (reached) => {
          if (reached === step) throw new Error('power cut');
        },
      }),
    ).rejects.toThrow(/power cut/);
    expect(committed).toBe(expected === 'new');
    await recoverSwitch(dataDir);
    expect(await stateOf(dataDir)).toBe(expected);
    // Running it again changes nothing.
    await recoverSwitch(dataDir);
    expect(await stateOf(dataDir)).toBe(expected);
  });

  it.each([
    ['maintenance/switch.json', 'old'],
    ['installation.json', 'new'],
    ['maintenance/history.json', 'new'],
  ] as const)('an I/O error writing %s ends in the %s state', async (file, expected) => {
    const { dataDir, input } = await fixture();
    // The atomic write fails because its temporary name is taken by a directory.
    const blocker = path.join(dataDir, `${file}.${process.pid}.tmp`);
    await mkdir(blocker);
    await expect(activate(input)).rejects.toThrow();
    if (expected === 'new') {
      // Still failing: the restart refuses to continue rather than read a mix.
      await expect(recoverSwitch(dataDir)).rejects.toThrow();
    }
    await rm(blocker, { recursive: true });
    await recoverSwitch(dataDir);
    expect(await stateOf(dataDir)).toBe(expected);
    if (expected === 'old') expect(existsSync(path.join(dataDir, 'maintenance'))).toBe(true);
  });

  it.each(steps)('a rollback interrupted at "%s" is old or new too', async (step, expected) => {
    const { dataDir, input } = await fixture();
    await activate(input);
    await expect(
      rollbackSwitch(dataDir, {
        holdQueuedRuns: async () => {},
        onStep: (reached) => {
          if (reached === step) throw new Error('power cut');
        },
      }),
    ).rejects.toThrow(/power cut/);
    await recoverSwitch(dataDir);
    const db = new DatabaseSync(path.join(dataDir, 'control.db'));
    const { label } = db.prepare('SELECT label FROM state').get() as { label: string };
    db.close();
    // "expected" is relative to the rollback: before it, the new data is live.
    expect(label).toBe(expected === 'old' ? 'new' : 'old');
    expect(await readFile(path.join(dataDir, 'credentials.json'), 'utf8')).toBe(label);
    expect(readStamp(dataDir)).toEqual(label === 'old' ? OLD_STAMP : CURRENT_STAMP);
    expect(await readHistory(dataDir)).toHaveLength(expected === 'old' ? 1 : 2);
  });

  it('never offers a rollback to volumes that a failed cleanup deleted', async () => {
    const { dataDir, input } = await fixture();
    await activate(input);
    const removed: number[] = [];
    let fail = true;
    const host = {
      ownScope: '',
      volumesOf: () => [],
      volumeExists: async () => true,
      removeVolume: async (_tenantId: string, revision: number) => {
        // At the moment of deletion, no record may still point at the volume.
        expect(await readHistory(dataDir)).toEqual([]);
        if (fail) throw new Error('daemon unreachable');
        removed.push(revision);
      },
    } as Partial<TenantDataHost> as TenantDataHost;
    await expect(cleanupRollbackTargets(dataDir, host, 0)).rejects.toThrow('unreachable');
    expect(await readHistory(dataDir)).toEqual([]);
    fail = false;
    await cleanupRollbackTargets(dataDir, host, 0);
    expect(removed).toEqual([0]);
    expect((await readdir(dataDir)).filter((name) => name.includes('.rollback-'))).toEqual([]);
  });

  it.each(['maintenance/cleanup.json', 'maintenance/history.json'])(
    'deletes nothing when %s cannot be written',
    async (file) => {
      const { dataDir, input } = await fixture();
      await activate(input);
      const blocker = path.join(dataDir, `${file}.${process.pid}.tmp`);
      await mkdir(blocker);
      const host = {
        ownScope: '',
        volumesOf: () => [],
        removeVolume: async () => {
          throw new Error('must not be reached');
        },
      } as Partial<TenantDataHost> as TenantDataHost;
      await expect(cleanupRollbackTargets(dataDir, host, 0)).rejects.toThrow(/EISDIR/);
      await rm(blocker, { recursive: true });
      await recoverSwitch(dataDir);
      const [record] = await readHistory(dataDir);
      // Either the record is still complete, or it is gone; its files are still there.
      if (record) expect(existsSync(path.join(dataDir, record.control!))).toBe(true);
    },
  );
});
