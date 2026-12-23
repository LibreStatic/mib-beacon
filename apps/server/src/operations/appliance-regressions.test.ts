/**
 * Upgrade, restore and backup against real engines and in-process workers: the failures
 * that used to lose data or repeat side effects.
 */
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import {
  ControlPlaneStore,
  createTenantKeyEnvelope,
  encryptTotpSecret,
} from '@mibbeacon/control-plane';
import { generateX25519Identity, identityToRecipient } from 'age-encryption';
import { afterEach, beforeAll, expect, it, vi } from 'vitest';

import { createServerSecretStore } from '../secrets';
import { localTenantDirectory } from '../workers/local-tenant-integration';
import { createBackup, listBackupFiles } from './backup';
import { CURRENT_STAMP, inspectInstallation, volumeRevision, writeStamp } from './installation';
import { restoreBackup, type RestoreOptions } from './restore';
import { createApplianceRuntime } from './runtime';
import { holdThroughWorkers, recoverSwitch, rollbackSwitch } from './switch';
import { upgradeInstallation } from './upgrade';

// Real engines, workers, and archives: generous on a loaded host.
vi.setConfig({ testTimeout: 60_000 });

let identity: string;
let recipient: string;
const directories: string[] = [];
const closers: (() => Promise<unknown> | void)[] = [];

beforeAll(async () => {
  identity = await generateX25519Identity();
  recipient = await identityToRecipient(identity);
});

afterEach(async () => {
  for (const close of closers.splice(0).reverse()) await close();
  for (const directory of directories.splice(0))
    await rm(directory, { recursive: true, force: true });
});

const temporary = async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'mib-ops-'));
  directories.push(directory);
  return directory;
};

async function open(dataDir: string, masterKey: Buffer) {
  const store = new ControlPlaneStore(path.join(dataDir, 'control.db'));
  const runtime = await createApplianceRuntime({}, dataDir);
  const workers = await runtime.createWorkers(store, masterKey);
  const host = runtime.maintenanceHost(workers);
  let closed = false;
  const close = async () => {
    if (closed) return;
    closed = true;
    await workers.shutdown();
    store.close();
  };
  closers.push(close);
  const start = (tenantId: string) =>
    workers.start(runtime.specFor(tenantId, volumeRevision(dataDir, tenantId)));
  const call = async <T>(tenantId: string, method: string, ...args: unknown[]): Promise<T> => {
    await start(tenantId);
    const result = (await workers.client.call({ applianceAdmin: true }, tenantId, 'engine.call', [
      method,
      args,
    ])) as { ok: boolean; value: T; error?: { message: string } };
    if (!result.ok) throw new Error(result.error?.message);
    return result.value;
  };
  return { store, runtime, workers, host, close, call };
}

function addTenant(store: ControlPlaneStore, slug: string, masterKey: Buffer): string {
  const tenant = store.createTenant({ slug, name: slug.toUpperCase() });
  const key = createTenantKeyEnvelope(tenant.id, masterKey);
  store.setTenantKeyEnvelope({ tenantId: tenant.id, keyVersion: 1, encryptedKey: key.envelope });
  return tenant.id;
}

const createAgent = (app: Awaited<ReturnType<typeof open>>, tenantId: string, name: string) =>
  app.call(tenantId, 'agents.create', {
    profile: { name, host: '192.0.2.10', version: 'v2c' },
    secrets: { community: `community-${name}` },
  });

const agentNames = async (app: Awaited<ReturnType<typeof open>>, tenantId: string) =>
  (await app.call<{ name: string }[]>(tenantId, 'agents.list')).map((agent) => agent.name).sort();

/** An appliance with two tenants, one administrator with TOTP, and a session. */
async function installation() {
  const dataDir = await temporary();
  const masterKey = randomBytes(32);
  await writeStamp(dataDir);
  const app = await open(dataDir, masterKey);
  const alpha = addTenant(app.store, 'alpha', masterKey);
  const beta = addTenant(app.store, 'beta', masterKey);
  const admin = app.store.createIdentity({
    username: 'admin',
    displayName: 'Admin',
    applianceAdmin: true,
  });
  app.store.setTotpFactor({
    identityId: admin.id,
    encryptedSecret: encryptTotpSecret('JBSWY3DPEHPK3PXP', masterKey).ciphertext,
    enabled: true,
    lastAcceptedStep: null,
  });
  await createServerSecretStore({
    filePath: path.join(dataDir, 'credentials.json'),
    key: masterKey.toString('base64'),
  }).set('appliance', 'legacy-secret');
  await createAgent(app, alpha, 'alpha-agent');
  await createAgent(app, beta, 'beta-agent');
  const backups = await temporary();
  const backup = (extra: Partial<Parameters<typeof createBackup>[0]> = {}) =>
    createBackup({
      dataDir,
      masterKey,
      host: app.host,
      recipients: [recipient],
      outputDirectory: backups,
      ...extra,
    });
  return { dataDir, masterKey, app, alpha, beta, admin, backups, backup };
}

const restoreInto = (
  dataDir: string,
  archivePath: string,
  extra: Partial<RestoreOptions> = {},
): Promise<Awaited<ReturnType<typeof restoreBackup>>> =>
  createApplianceRuntime({}, dataDir).then((runtime) =>
    restoreBackup({
      dataDir,
      archivePath,
      identity,
      hostFor: runtime.offlineHost,
      ...extra,
    }),
  );

const tenantDatabase = (dataDir: string, tenantId: string) =>
  path.join(
    localTenantDirectory(dataDir, tenantId, volumeRevision(dataDir, tenantId)),
    'mibbeacon.db',
  );

/** A command that leaves one line per execution, queued to run in a moment. */
async function queueCommand(installed: Awaited<ReturnType<typeof installation>>) {
  const { app, alpha, dataDir } = installed;
  const marker = path.join(await temporary(), 'ran.txt');
  await app.call(alpha, 'automation.settings.update', { commandActionsEnabled: true });
  const profile = await app.call<{ id: string }>(alpha, 'automation.profiles.save', {
    kind: 'command-template',
    name: 'mark',
    config: { executable: '/bin/sh', fixedArgs: ['-c', `echo ran >> ${marker}`] },
  });
  const db = new DatabaseSync(tenantDatabase(dataDir, alpha));
  const due = Date.now() + 4_000;
  db.prepare(
    `INSERT INTO automation_runs (id, trigger_json, action_id, action_kind, action_ordinal,
       snapshot_json, state, attempt, next_attempt_at, created_at, updated_at, revision, source_id)
     VALUES ('r1', ?, 'a', 'command', 0, ?, 'queued', 0, ?, ?, ?, 0, 'r')`,
  ).run(
    JSON.stringify({ kind: 'trap-rule', trapId: 't', ruleId: 'r' }),
    JSON.stringify({ templateId: profile.id, arguments: {} }),
    due,
    Date.now(),
    Date.now(),
  );
  db.close();
  return {
    due,
    executions: async () =>
      (await readFile(marker, 'utf8').catch(() => '')).split('\n').filter(Boolean).length,
  };
}

const pause = (until: number) =>
  new Promise((resolve) => setTimeout(resolve, Math.max(0, until - Date.now())));

const runState = (dataDir: string, tenantId: string) => {
  const db = new DatabaseSync(tenantDatabase(dataDir, tenantId));
  const row = db.prepare("SELECT state, error_code FROM automation_runs WHERE id = 'r1'").get() as {
    state: string;
    error_code: string | null;
  };
  db.close();
  return row;
};

it('does not report an upgrade whose tenant migration fails', async () => {
  const s = await installation();
  await s.app.close();
  const db = new DatabaseSync(tenantDatabase(s.dataDir, s.alpha));
  db.exec('DELETE FROM schema_migrations WHERE id >= 21'); // tables stay, so it fails again
  db.close();
  await writeStamp(s.dataDir, { ...CURRENT_STAMP, engineSchema: 20 });
  const runtime = await createApplianceRuntime({}, s.dataDir);
  await expect(
    upgradeInstallation({
      dataDir: s.dataDir,
      masterKey: s.masterKey,
      identity,
      backupDirectory: s.backups,
      hostFor: runtime.offlineHost,
    }),
  ).rejects.toThrow();
  expect(volumeRevision(s.dataDir, s.alpha)).toBe(0);
  expect(inspectInstallation(s.dataDir)).toBe('upgrade-required');
});

it('never carries out queued actions while restoring, and holds them for the operator', async () => {
  const s = await installation();
  const queued = await queueCommand(s);
  const backup = await s.backup();
  await s.app.close();
  await pause(queued.due + 200);
  const options = { configuredMasterKey: s.masterKey };
  await restoreInto(s.dataDir, backup.path, { ...options, rehearse: true });
  await restoreInto(s.dataDir, backup.path, options);
  expect(await queued.executions()).toBe(0);
  expect(runState(s.dataDir, s.alpha)).toEqual({ state: 'uncertain', error_code: 'RESTORED_COPY' });

  // The server starts: nothing runs until the operator sends it again.
  const after = await open(s.dataDir, s.masterKey);
  await after.call(s.alpha, 'agents.list');
  await pause(Date.now() + 1_500);
  expect(await queued.executions()).toBe(0);
  await after.call(s.alpha, 'automation.runs.retry', 'r1');
  await expect.poll(queued.executions, { timeout: 10_000 }).toBe(1);
  await after.close();
});

it('keeps queued work across an upgrade and holds it in the data a rollback revives', async () => {
  const s = await installation();
  const queued = await queueCommand(s);
  await s.app.close();
  await writeStamp(s.dataDir, { ...CURRENT_STAMP, engineSchema: CURRENT_STAMP.engineSchema - 1 });
  const runtime = await createApplianceRuntime({}, s.dataDir);
  await upgradeInstallation({
    dataDir: s.dataDir,
    masterKey: s.masterKey,
    identity,
    backupDirectory: s.backups,
    hostFor: runtime.offlineHost,
  });
  expect(await queued.executions()).toBe(0);
  expect(runState(s.dataDir, s.alpha).state).toBe('queued');
  await rollbackSwitch(s.dataDir, {
    holdQueuedRuns: holdThroughWorkers((database) => {
      const store = new ControlPlaneStore(database);
      const host = runtime.offlineHost(store, s.masterKey, database);
      return { host, close: () => store.close() };
    }),
  });
  expect(volumeRevision(s.dataDir, s.alpha)).toBe(0);
  expect(runState(s.dataDir, s.alpha).state).toBe('uncertain');
});

it('keeps the new volumes and key file when a step after the commit fails', async () => {
  const s = await installation();
  const backup = await s.backup();
  await s.app.close();
  const keyFile = path.join(await temporary(), 'master.key');
  const blocker = path.join(s.dataDir, `installation.json.${process.pid}.tmp`);
  await mkdir(blocker);
  await expect(
    restoreInto(s.dataDir, backup.path, { installMasterKeyPath: keyFile }),
  ).rejects.toThrow('committed');
  await rm(blocker, { recursive: true });
  expect(existsSync(keyFile)).toBe(true);
  await recoverSwitch(s.dataDir);
  expect(volumeRevision(s.dataDir, s.alpha)).toBe(1);
  const after = await open(s.dataDir, s.masterKey);
  expect(await agentNames(after, s.alpha)).toEqual(['alpha-agent']);
});

it('never takes over a volume that already exists', async () => {
  const s = await installation();
  const backup = await s.backup();
  await s.app.close();
  await restoreInto(s.dataDir, backup.path, { configuredMasterKey: s.masterKey });
  const first = await open(s.dataDir, s.masterKey);
  await createAgent(first, s.alpha, 'only-here');
  await first.close();
  // Another installation on the same storage, as two data directories on one daemon are.
  const shared = await createApplianceRuntime({}, s.dataDir);
  const other = await temporary();
  await restoreInto(other, backup.path, {
    newMasterKey: randomBytes(32),
    hostFor: shared.offlineHost,
    rehearse: true,
  });
  const again = await open(s.dataDir, s.masterKey);
  expect(await agentNames(again, s.alpha)).toEqual(['alpha-agent', 'only-here']);
});

it('fails a backup loudly, and keeps the old ones, when a tenant volume is missing', async () => {
  const s = await installation();
  const good = await s.backup();
  await s.app.close();
  await rm(localTenantDirectory(s.dataDir, s.alpha, 0), { recursive: true });
  const app = await open(s.dataDir, s.masterKey);
  await expect(
    createBackup({
      dataDir: s.dataDir,
      masterKey: s.masterKey,
      host: app.host,
      recipients: [recipient],
      outputDirectory: s.backups,
      keep: 1,
    }),
  ).rejects.toThrow('is missing');
  expect((await listBackupFiles(s.backups)).map((file) => file.name)).toEqual([
    path.basename(good.path),
  ]);
  expect(existsSync(localTenantDirectory(s.dataDir, s.alpha, 0))).toBe(false);
  // Only that tenant stops; a brand new one starts.
  const gamma = addTenant(app.store, 'gamma', s.masterKey);
  await createAgent(app, gamma, 'gamma-agent');
  expect(await agentNames(app, s.beta)).toEqual(['beta-agent']);
});

it('removes the volumes of a failed restore after releasing their workers', async () => {
  const s = await installation();
  const backup = await s.backup();
  await s.app.close();
  const runtime = await createApplianceRuntime({}, s.dataDir);
  await expect(
    restoreInto(s.dataDir, backup.path, {
      configuredMasterKey: s.masterKey,
      // As a container daemon does: a volume that a worker has mounted cannot be removed.
      hostFor: (...args) => {
        const host = runtime.offlineHost(...args);
        let released = false;
        return {
          ...host,
          close: async () => {
            await host.close();
            released = true;
          },
          removeVolume: async (...volume) => {
            if (!released) throw new Error('volume is in use');
            await host.removeVolume(...volume);
          },
          open: async (...tenant) => {
            const session = await host.open(...tenant);
            return {
              close: session.close,
              call: async <T>(operation: string, input?: Record<string, unknown>) => {
                if (operation === 'restore-commit') throw new Error('injected failure');
                return session.call<T>(operation, input);
              },
            };
          },
        };
      },
    }),
  ).rejects.toThrow('injected failure');
  for (const id of [s.alpha, s.beta])
    expect(existsSync(localTenantDirectory(s.dataDir, id, 1))).toBe(false);
});

it('rolls back past a damaged older volume only for a tenant that is named', async () => {
  const s = await installation();
  await s.app.close();
  await writeStamp(s.dataDir, { ...CURRENT_STAMP, engineSchema: CURRENT_STAMP.engineSchema - 1 });
  const runtime = await createApplianceRuntime({}, s.dataDir);
  await upgradeInstallation({
    dataDir: s.dataDir,
    masterKey: s.masterKey,
    identity,
    backupDirectory: s.backups,
    hostFor: runtime.offlineHost,
  });
  const damaged = path.join(localTenantDirectory(s.dataDir, s.alpha, 0), 'mibbeacon.db');
  await rm(`${damaged}-wal`, { force: true });
  await writeFile(damaged, 'junk'.repeat(2048));
  const rollback = (skip?: Set<string>) =>
    rollbackSwitch(s.dataDir, {
      holdQueuedRuns: holdThroughWorkers((database) => {
        const store = new ControlPlaneStore(database);
        const host = runtime.offlineHost(store, s.masterKey, database);
        return { host, close: () => store.close() };
      }, skip),
    });
  await expect(rollback()).rejects.toThrow(`--skip-tenant ${s.alpha}`);
  expect(volumeRevision(s.dataDir, s.alpha)).toBe(1);
  await rollback(new Set([s.alpha]));
  expect(volumeRevision(s.dataDir, s.alpha)).toBe(0);
  expect(volumeRevision(s.dataDir, s.beta)).toBe(0);
});

it('takes a full backup although the worker quota is full', async () => {
  const s = await installation();
  for (let index = 0; index < 19; index += 1) addTenant(s.app.store, `t${index}`, s.masterKey);
  const ids = s.app.store.listTenants().map((tenant) => tenant.id);
  // 21 tenants, the last one in the list stopped.
  for (const id of ids.slice(0, 20)) await s.app.workers.start(s.app.runtime.specFor(id, 0));
  expect(s.app.workers.supervisor.activeWorkerCount).toBe(20);
  await expect(s.backup()).resolves.toMatchObject({ path: expect.any(String) });
  expect(s.app.workers.supervisor.activeWorkerCount).toBe(20);
  await expect(s.app.workers.start(s.app.runtime.specFor(ids[20]!, 0))).rejects.toThrow(
    'Maximum active',
  );
});
