import { createHash, randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { appendFile, mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

import {
  ControlPlaneStore,
  createTenantKeyEnvelope,
  decryptTenantKeyEnvelope,
  decryptTotpSecret,
  encryptTotpSecret,
  SessionService,
  AuthService,
  AuthorizationService,
  ServiceAccountService,
} from '@mibbeacon/control-plane';
import { Encrypter, generateX25519Identity, identityToRecipient } from 'age-encryption';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { createServerSecretStore } from '../secrets';
import { localTenantDirectory } from '../workers/local-tenant-integration';
import {
  beginTenantRestore,
  createTenantSnapshot,
  writeTenantRestoreChunk,
} from '../workers/worker-checkpoint';
import { createTenantKeyCodec } from '../workers/worker-process';
import { readArchive, type BackupManifest } from './archive';
import { createBackup, listBackupFiles } from './backup';
import {
  acquireInstallationLock,
  assertStartableInstallation,
  inspectInstallation,
  MaintenanceGate,
  readStamp,
  volumeRevision,
  writeStamp,
  CURRENT_STAMP,
  assertMasterKeyOpensTenants,
} from './installation';
import { restoreBackup, verifyBackup, type RestoreOptions } from './restore';
import { createControlPlaneHttpHandler } from '../control-plane-http';
import { createApplianceRuntime, assertRuntimeSocketOwner } from './runtime';
import { createMaintenanceService } from './service';
import { cleanupRollbackTargets, readHistory, rollbackSwitch, holdThroughWorkers } from './switch';
import type { TenantDataHost } from './tenant-host';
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

/** Decrypts the tenant's credential file the way only its worker normally can. */
async function credentials(dataDir: string, tenantId: string, masterKey: Buffer) {
  const store = new ControlPlaneStore(path.join(dataDir, 'control.db'));
  const envelope = store.getTenantKeyEnvelope(tenantId)!.encryptedKey;
  store.close();
  const codec = createTenantKeyCodec(decryptTenantKeyEnvelope(tenantId, envelope, masterKey));
  const directory = localTenantDirectory(dataDir, tenantId, volumeRevision(dataDir, tenantId));
  const values = JSON.parse(await readFile(path.join(directory, 'credentials.json'), 'utf8'));
  return Object.values(values as Record<string, string>).map((value) => codec.decrypt(value));
}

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

/** What the command line passes to a rollback. */
const holding = (dataDir: string, masterKey: Buffer) => ({
  holdQueuedRuns: holdThroughWorkers((database) => {
    const store = new ControlPlaneStore(database);
    const host: Promise<TenantDataHost> = createApplianceRuntime({}, dataDir).then((runtime) =>
      runtime.offlineHost(store, masterKey),
    );
    return {
      host: {
        open: async (...args) => (await host).open(...args),
        removeVolume: async (...args) => (await host).removeVolume(...args),
        volumeExists: async (...args) => (await host).volumeExists(...args),
        close: async () => (await host).close(),
      },
      close: () => store.close(),
    };
  }),
});

const names = async (directory: string) => (await readdir(directory).catch(() => [])).sort();

describe('consistent encrypted backup', () => {
  it('snapshots a running appliance during writes and restores consistent secrets', async () => {
    const { dataDir, masterKey, app, alpha, beta, backups, backup } = await installation();
    let writing = true;
    let written = 0;
    const writer = (async () => {
      while (writing) await createAgent(app, alpha, `live-${(written += 1)}`);
    })();
    const gate = new MaintenanceGate();
    const result = await backup({ gate });
    writing = false;
    await writer;
    expect(gate.active).toBe(false);
    expect(result).toMatchObject({ mode: 'full', tenants: 2, skippedFiles: 0 });
    expect(await names(backups)).toEqual(
      [path.basename(result.path), `${path.basename(result.path)}.sha256`].sort(),
    );
    const bytes = await readFile(result.path);
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(result.sha256);
    expect(bytes.includes(masterKey)).toBe(false);
    expect(bytes.includes(Buffer.from('community-alpha-agent'))).toBe(false);

    let manifest!: BackupManifest;
    await readArchive(result.path, identity, { manifest: (value) => void (manifest = value) });
    expect(manifest.entries.map((entry) => entry.name)).toEqual(
      expect.arrayContaining([
        'keys/master.key',
        'control/control.db',
        `tenants/${alpha}/mibbeacon.db`,
        `tenants/${beta}/credentials.json`,
      ]),
    );
    // Nothing is left in the data directory or the tenant volumes.
    expect(await names(path.join(dataDir, 'maintenance'))).toEqual([]);
    expect(await names(path.join(localTenantDirectory(dataDir, alpha, 0), 'tmp'))).toEqual([]);

    const restored = await temporary();
    const report = await restoreInto(restored, result.path, {
      configuredMasterKey: masterKey,
    });
    expect(report.tenants).toHaveLength(2);
    const after = await open(restored, masterKey);
    const agents = await agentNames(after, alpha);
    const secrets = await credentials(restored, alpha, masterKey);
    for (const name of agents) expect(secrets).toContain(`community-${name}`);
    expect(await agentNames(after, beta)).toEqual(['beta-agent']);
  });

  it('gives a tenant backup only that tenant and its key', async () => {
    const { alpha, backup } = await installation();
    const result = await backup({ tenantId: alpha });
    let entries: string[] = [];
    await readArchive(result.path, identity, {
      manifest: (value) => void (entries = value.entries.map((entry) => entry.name)),
    });
    expect(entries).toContain(`keys/tenant/${alpha}.key`);
    expect(entries.every((name) => name.includes(alpha))).toBe(true);
    expect(entries).not.toContain('keys/master.key');
  });

  it('refuses a missing recipient, a wrong master key, and cancellation without residue', async () => {
    const { backups, backup } = await installation();
    await expect(backup({ recipients: [] })).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    await expect(backup({ masterKey: randomBytes(32) })).rejects.toMatchObject({
      code: 'WRONG_KEY',
    });
    await expect(backup({ signal: AbortSignal.abort() })).rejects.toMatchObject({
      code: 'CANCELLED',
    });
    expect(await names(backups)).toEqual([]);
  });

  it('removes the partial archive and releases tenants when the disk fills', async () => {
    const { dataDir, alpha, app, backups, backup } = await installation();
    const full = {
      ...app.host,
      open: async (tenantId: string, revision: number) => {
        const session = await app.host.open(tenantId, revision);
        return {
          close: session.close,
          call: <T>(operation: string, input?: Record<string, unknown>) => {
            if (operation === 'read')
              throw Object.assign(new Error('ENOSPC: no space left'), { code: 'ENOSPC' });
            return session.call<T>(operation, input);
          },
        };
      },
    };
    await expect(backup({ host: full })).rejects.toMatchObject({ code: 'NO_SPACE' });
    expect(await names(backups)).toEqual([]);
    expect(await names(path.join(localTenantDirectory(dataDir, alpha, 0), 'tmp'))).toEqual([]);
    await expect(createAgent(app, alpha, 'after-failure')).resolves.toBeDefined();
  });

  it('keeps only the newest archives of a kind', async () => {
    const { backups, backup, alpha } = await installation();
    await backup({ tenantId: alpha, now: () => 1_000 });
    for (const time of [2_000, 3_000, 4_000]) await backup({ keep: 2, now: () => time });
    const kept = await listBackupFiles(backups);
    expect(kept.filter((item) => item.kind === 'full')).toHaveLength(2);
    expect(kept.filter((item) => item.kind !== 'full')).toHaveLength(1);
  });
});

describe('restore and disaster recovery', () => {
  it('rewraps every secret to a new master key and invalidates sessions', async () => {
    const source = await installation();
    new SessionService(source.app.store).create({ identityId: source.admin.id });
    const { path: archive } = await source.backup();
    const target = await temporary();
    const newKey = randomBytes(32);

    await expect(
      restoreInto(target, archive, { configuredMasterKey: newKey }),
    ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    expect(await names(target)).toEqual([]);

    const report = await restoreInto(target, archive, { newMasterKey: newKey });
    expect(report.sessionsRevoked).toBe(1);
    expect(report.tenants.every((tenant) => tenant.secrets > 0)).toBe(true);
    const store = new ControlPlaneStore(path.join(target, 'control.db'));
    const factor = store.getTotpFactor(source.admin.id)!;
    expect(decryptTotpSecret(factor.encryptedSecret, newKey)).toBe('JBSWY3DPEHPK3PXP');
    store.close();
    const legacy = createServerSecretStore({
      filePath: path.join(target, 'credentials.json'),
      key: newKey.toString('base64'),
    });
    await expect(legacy.get('appliance')).resolves.toBe('legacy-secret');
    expect(await credentials(target, source.alpha, newKey)).toEqual(['community-alpha-agent']);
  });

  it('installs the archived master key into a new private file', async () => {
    const source = await installation();
    const { path: archive } = await source.backup();
    const target = await temporary();
    const keyFile = path.join(await temporary(), 'master.key');
    await restoreInto(target, archive, { installMasterKeyPath: keyFile });
    expect((await readFile(keyFile, 'utf8')).trim()).toBe(source.masterKey.toString('base64'));
    // Left over from an attempt that was interrupted: the same key is accepted and kept.
    await restoreInto(target, archive, { installMasterKeyPath: keyFile });
    await writeFile(keyFile, 'another key\n');
    await expect(
      restoreInto(target, archive, { installMasterKeyPath: keyFile }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(await readFile(keyFile, 'utf8')).toBe('another key\n');
  });

  it('switches an existing installation atomically and rolls back', async () => {
    const source = await installation();
    const { dataDir, masterKey, alpha, app } = source;
    const { path: archive } = await source.backup();
    await createAgent(app, alpha, 'after-backup');
    await app.close();

    await restoreInto(dataDir, archive, { configuredMasterKey: masterKey });
    expect(volumeRevision(dataDir, alpha)).toBe(1);
    let current = await open(dataDir, masterKey);
    expect(await agentNames(current, alpha)).toEqual(['alpha-agent']);
    await current.close();

    await rollbackSwitch(dataDir, holding(dataDir, masterKey));
    expect(volumeRevision(dataDir, alpha)).toBe(0);
    current = await open(dataDir, masterKey);
    expect(await agentNames(current, alpha)).toEqual(['after-backup', 'alpha-agent']);
    await current.close();

    // Cleanup removes only volumes that no database references.
    const runtime = await createApplianceRuntime({}, dataDir);
    const offline = runtime.offlineHost(new ControlPlaneStore(':memory:'), masterKey);
    await cleanupRollbackTargets(dataDir, offline, 0);
    expect(existsSync(localTenantDirectory(dataDir, alpha, 0))).toBe(true);
    expect(existsSync(localTenantDirectory(dataDir, alpha, 1))).toBe(false);
    expect(await readHistory(dataDir)).toEqual([]);
  });

  it('restores one tenant under a new ID and a new key', async () => {
    const source = await installation();
    const { dataDir, masterKey, alpha, app } = source;
    const { path: archive } = await source.backup({ tenantId: alpha });
    await app.close();

    await expect(
      restoreInto(dataDir, archive, { configuredMasterKey: randomBytes(32) }),
    ).rejects.toMatchObject({ code: 'WRONG_KEY' });
    const report = await restoreInto(dataDir, archive, { configuredMasterKey: masterKey });
    const [tenant] = report.tenants;
    expect(tenant!.id).not.toBe(alpha);
    expect(tenant!.sourceId).toBe(alpha);
    expect(await credentials(dataDir, tenant!.id, masterKey)).toEqual(['community-alpha-agent']);
    const current = await open(dataDir, masterKey);
    expect(current.store.getTenant(tenant!.id)!.slug).toBe('alpha-restored');
    expect(await agentNames(current, tenant!.id)).toEqual(['alpha-agent']);
    const read = async (id: string) => {
      const envelope = current.store.getTenantKeyEnvelope(id)!.encryptedKey;
      return decryptTenantKeyEnvelope(id, envelope, masterKey).toString('hex');
    };
    expect(await read(tenant!.id)).not.toBe(await read(alpha));
  });

  it('rehearses without changing anything', async () => {
    const source = await installation();
    const { dataDir, masterKey, alpha, app } = source;
    const { path: archive } = await source.backup();
    await app.close();
    const report = await restoreInto(dataDir, archive, {
      configuredMasterKey: masterKey,
      rehearse: true,
    });
    expect(report).toMatchObject({ rehearsal: true, switchId: null });
    expect(await readHistory(dataDir)).toEqual([]);
    expect(volumeRevision(dataDir, alpha)).toBe(0);
    expect(existsSync(localTenantDirectory(dataDir, alpha, 1))).toBe(false);
  });

  it.each(['control-staged', 'tenant-restored', 'checked', 'linked', 'recorded'] as const)(
    'keeps the live installation when interrupted after %s',
    async (stop) => {
      const source = await installation();
      const { dataDir, masterKey, alpha, app } = source;
      const { path: archive } = await source.backup();
      await createAgent(app, alpha, 'after-backup');
      await app.close();
      await expect(
        restoreInto(dataDir, archive, {
          configuredMasterKey: masterKey,
          onPhase: (phase) => {
            if (phase === stop) throw new Error('interrupted');
          },
        }),
      ).rejects.toThrow('interrupted');
      expect(existsSync(localTenantDirectory(dataDir, alpha, 1))).toBe(false);
      const current = await open(dataDir, masterKey);
      expect(await agentNames(current, alpha)).toEqual(['after-backup', 'alpha-agent']);
      await current.close();
      await restoreInto(dataDir, archive, { configuredMasterKey: masterKey });
      expect(volumeRevision(dataDir, alpha)).toBeGreaterThan(0);
    },
  );

  it('keeps the live installation when a tenant volume fills', async () => {
    const source = await installation();
    const { dataDir, masterKey, alpha, app } = source;
    const { path: archive } = await source.backup();
    await app.close();
    const runtime = await createApplianceRuntime({}, dataDir);
    await expect(
      restoreInto(dataDir, archive, {
        configuredMasterKey: masterKey,
        hostFor: (store, key) => {
          const host = runtime.offlineHost(store, key);
          return {
            ...host,
            open: async (tenantId, revision) => {
              const session = await host.open(tenantId, revision);
              return {
                close: session.close,
                call: <T>(operation: string, input?: Record<string, unknown>) => {
                  if (operation === 'restore-write')
                    throw Object.assign(new Error('ENOSPC'), { code: 'ENOSPC' });
                  return session.call<T>(operation, input);
                },
              };
            },
          };
        },
      }),
    ).rejects.toMatchObject({ code: 'NO_SPACE' });
    expect(volumeRevision(dataDir, alpha)).toBe(0);
    expect(await names(path.join(dataDir, 'maintenance'))).toEqual([]);
  });
});

describe('hostile and damaged archives', () => {
  /** Encrypts arbitrary content, as anyone holding the public recipient could. */
  async function forge(manifest: unknown, body = Buffer.alloc(0)): Promise<string> {
    const header = Buffer.from(JSON.stringify(manifest));
    const length = Buffer.alloc(4);
    length.writeUInt32BE(header.byteLength);
    const encrypter = new Encrypter();
    encrypter.addRecipient(recipient);
    const file = path.join(await temporary(), 'forged.mbbak');
    await writeFile(
      file,
      await encrypter.encrypt(
        Buffer.concat([Buffer.from('MIBBEACON-BACKUP\n'), length, header, body]),
      ),
    );
    return file;
  }
  const tenantId = '11111111-1111-4111-8111-111111111111';
  const empty = createHash('sha256').digest('hex');
  const manifest = (change: Record<string, unknown> = {}) => ({
    format: 'mibbeacon-backup',
    formatVersion: 1,
    appVersion: '0.0.0',
    createdAt: 1,
    mode: 'full',
    controlSchema: 1,
    engineSchema: 1,
    keyEnvelopeVersion: 1,
    tenants: [{ id: tenantId, slug: 'x', name: 'X', engineSchema: 1, volumeRevision: 0 }],
    entries: [],
    ...change,
  });
  const entry = (name: string, extra: Record<string, unknown> = {}) => ({
    name,
    size: 0,
    sha256: empty,
    ...extra,
  });

  it.each([
    ['traversal', `tenants/${tenantId}/../../control.db`],
    ['absolute', '/etc/passwd'],
    ['backslash', `tenants/${tenantId}/a\\..\\b`],
    ['unlisted tenant', 'tenants/22222222-2222-4222-8222-222222222222/mibbeacon.db'],
    ['reserved tmp', `tenants/${tenantId}/tmp/x`],
  ])('rejects a %s entry', async (_label, name) => {
    const file = await forge(manifest({ entries: [entry(name)] }));
    await expect(verifyBackup(file, identity)).rejects.toMatchObject({ code: 'CORRUPT' });
  });

  it('rejects links, duplicates, trailing data, and foreign content', async () => {
    const name = `tenants/${tenantId}/a`;
    const cases = [
      await forge(manifest({ entries: [entry(name, { type: 'symlink', target: '/etc' })] })),
      await forge(manifest({ entries: [entry(name), entry(name)] })),
      await forge(manifest(), Buffer.from('trailing')),
      await forge({ format: 'other' }),
    ];
    for (const file of cases)
      await expect(readArchive(file, identity)).rejects.toMatchObject({ code: 'CORRUPT' });
  });

  it('rejects newer schemas and formats before writing anything', async () => {
    for (const change of [{ controlSchema: 999 }, { engineSchema: 999 }, { formatVersion: 2 }]) {
      const file = await forge(manifest(change));
      await expect(verifyBackup(file, identity)).rejects.toMatchObject({ code: 'UNSUPPORTED' });
    }
  });

  it('rejects a full backup without its key entry', async () => {
    const file = await forge(manifest());
    await expect(verifyBackup(file, identity)).rejects.toMatchObject({ code: 'MISSING_KEY' });
  });

  it('detects truncation, tampering, and a wrong identity', async () => {
    const source = await installation();
    const { path: archive } = await source.backup();
    const bytes = await readFile(archive);
    const damaged = path.join(await temporary(), 'damaged.mbbak');
    const target = await temporary();
    const variants = [
      bytes.subarray(0, bytes.length - 1),
      bytes.subarray(0, Math.floor(bytes.length / 2)),
      bytes.subarray(0, 40),
      Buffer.concat([bytes, Buffer.from('x')]),
      ...[bytes.length - 10, Math.floor(bytes.length / 2), 30].map((index) => {
        const copy = Buffer.from(bytes);
        copy[index]! ^= 1;
        return copy;
      }),
    ];
    for (const variant of variants) {
      await writeFile(damaged, variant);
      await expect(
        restoreInto(target, damaged, { configuredMasterKey: source.masterKey }),
      ).rejects.toMatchObject({ code: expect.stringMatching(/CORRUPT|WRONG_KEY/) });
    }
    await expect(verifyBackup(archive, await generateX25519Identity())).rejects.toMatchObject({
      code: 'WRONG_KEY',
    });
    expect(await names(target)).toEqual([]);
  });
});

describe('tenant volume boundaries', () => {
  it('never follows links while taking a snapshot or writing a restore', async () => {
    const root = await temporary();
    const outside = await temporary();
    await writeFile(path.join(outside, 'secret'), 'host data');
    await symlink(path.join(outside, 'secret'), path.join(root, 'leak'));
    await symlink(outside, path.join(root, 'leak-dir'));
    await writeFile(path.join(root, 'kept'), 'tenant data');
    const snapshot = await createTenantSnapshot(root);
    expect(snapshot.files.map((file) => file.path)).toEqual(['kept']);
    expect(snapshot.skipped).toBe(2);

    // A volume with content belongs to somebody and is never emptied.
    await expect(beginTenantRestore(root)).rejects.toThrow('already holds data');
    expect(await readFile(path.join(root, 'kept'), 'utf8')).toBe('tenant data');
    await rm(root, { recursive: true, force: true });
    await mkdir(root);
    await beginTenantRestore(root);
    for (const name of ['../escape', '/etc/x', 'a/../../x'])
      await expect(writeTenantRestoreChunk(root, name, 0, '')).rejects.toThrow('Invalid');
    await mkdir(path.join(root, 'tmp/restore'), { recursive: true });
    await symlink(outside, path.join(root, 'tmp/restore/link'));
    await expect(writeTenantRestoreChunk(root, 'link/x', 0, '')).rejects.toThrow('symlink');
    expect(await names(outside)).toEqual(['secret']);
  });
});

describe('startup key check', () => {
  it('refuses a master key that cannot open the stored tenant keys', async () => {
    const { app, masterKey } = await installation();
    expect(() => assertMasterKeyOpensTenants(app.store, masterKey)).not.toThrow();
    expect(() => assertMasterKeyOpensTenants(app.store, randomBytes(32))).toThrow(
      expect.objectContaining({ code: 'WRONG_KEY' }),
    );
  });
});

describe('upgrade', () => {
  it('backs up, rehearses, switches, and can be rolled back', async () => {
    const source = await installation();
    const { dataDir, masterKey, alpha, app, backups } = source;
    await app.close();
    const older = { ...CURRENT_STAMP, appVersion: '0.0.1', engineSchema: 1 };
    await writeStamp(dataDir, older);
    expect(inspectInstallation(dataDir)).toBe('upgrade-required');
    expect(() => assertStartableInstallation(dataDir, false)).toThrow('upgrade');

    const runtime = await createApplianceRuntime({}, dataDir);
    const stages: string[] = [];
    const run = (onPhase?: (stage: string) => void) =>
      upgradeInstallation({
        dataDir,
        masterKey,
        identity,
        backupDirectory: backups,
        hostFor: runtime.offlineHost,
        onPhase: (stage) => {
          stages.push(stage);
          onPhase?.(stage);
        },
      });

    await expect(
      run((stage) => {
        if (stage === 'rehearsal') throw new Error('migration failed');
      }),
    ).rejects.toThrow('migration failed');
    expect(readStamp(dataDir)).toEqual(older);
    expect(volumeRevision(dataDir, alpha)).toBe(0);

    stages.length = 0;
    const result = await run();
    expect(result).toMatchObject({ upgraded: true, tenants: 2 });
    expect([...new Set(stages)]).toEqual(['backup', 'rehearsal', 'apply']);
    expect(inspectInstallation(dataDir)).toBe('current');
    await expect(run()).resolves.toMatchObject({ upgraded: false });

    await rollbackSwitch(dataDir, holding(dataDir, masterKey));
    expect(readStamp(dataDir)).toEqual(older);
    expect(volumeRevision(dataDir, alpha)).toBe(0);
  });

  it('refuses newer data and a second process on the same directory', async () => {
    const dataDir = await temporary();
    new ControlPlaneStore(path.join(dataDir, 'control.db')).close();
    await writeStamp(dataDir, { ...CURRENT_STAMP, engineSchema: 999 });
    expect(() => assertStartableInstallation(dataDir, true)).toThrow('newer');
    const release = await acquireInstallationLock(dataDir);
    await expect(acquireInstallationLock(dataDir)).rejects.toMatchObject({ code: 'LOCKED' });
    release();
    (await acquireInstallationLock(dataDir))();
  });
});

describe('administration surface', () => {
  it('lets only an appliance administrator with a CSRF token create backups', async () => {
    const source = await installation();
    const { app, dataDir, masterKey, backups, admin } = source;
    const sessions = new SessionService(app.store);
    const origin = 'https://beacon.test';
    const service = createMaintenanceService({
      dataDir,
      masterKey,
      store: app.store,
      host: app.host,
      backupDirectory: backups,
      gate: new MaintenanceGate(),
    });
    const handler = createControlPlaneHttpHandler({
      store: app.store,
      auth: new AuthService(app.store, { encryptionKey: masterKey }),
      authorization: new AuthorizationService(app.store),
      serviceAccounts: new ServiceAccountService(app.store, new AuthorizationService(app.store)),
      sessions,
      tenantKeyMasterKey: masterKey,
      csrfKey: masterKey,
      allowedOrigins: [origin],
      maintenance: service,
    });
    const server = http.createServer((req, res) => void handler(req, res));
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    closers.push(() => new Promise<void>((resolve) => server.close(() => resolve())));
    const url = `http://127.0.0.1:${(server.address() as { port: number }).port}/api/v1/admin/backups`;

    expect((await fetch(url)).status).toBe(401);
    const session = sessions.create({ identityId: admin.id });
    const { deriveCsrf } = await import('../http/csrf');
    const csrf = deriveCsrf(masterKey, session.session.id, session.token);
    const cookie = `mib_session=${session.token}; mib_csrf=${csrf}`;
    const post = (headers: Record<string, string>) =>
      fetch(url, {
        method: 'POST',
        headers: { cookie, 'content-type': 'application/json', ...headers },
        body: JSON.stringify({ recipient }),
      });
    expect((await post({})).status).toBe(403);
    const created = await post({ origin, 'x-csrf-token': csrf });
    expect(created.status).toBe(201);
    const body = (await created.json()) as { backup: { path: string } };
    expect(body.backup.path).not.toContain('/');
    const verify = async (name: string) => {
      const response = await fetch(`${url}/${name}/verify`, {
        method: 'POST',
        headers: { cookie, origin, 'x-csrf-token': csrf, 'content-type': 'application/json' },
        body: '{}',
      });
      return { status: response.status, body: (await response.json()) as { intact?: boolean } };
    };
    expect(await verify(body.backup.path)).toMatchObject({ status: 200, body: { intact: true } });
    await appendFile(path.join(backups, body.backup.path), 'tampered');
    expect((await verify(body.backup.path)).body.intact).toBe(false);
    expect((await verify('control.db')).status).toBe(404);
    const listed = (await (await fetch(url, { headers: { cookie } })).json()) as {
      backups: unknown[];
    };
    expect(listed.backups).toHaveLength(1);
    expect(app.store.listAuditEvents().some((event) => event.action === 'appliance.backup')).toBe(
      true,
    );
  });

  it('holds only API writes during the consistency point', async () => {
    const gate = new MaintenanceGate();
    expect(gate.blocks('POST', '/api/v1/tenants')).toBe(false);
    await gate.hold(async () => {
      expect(gate.blocks('POST', '/api/v1/tenants')).toBe(true);
      expect(gate.blocks('GET', '/api/v1/tenants')).toBe(false);
      expect(gate.blocks('POST', '/api/v1/auth/login')).toBe(false);
    });
  });

  it('refuses a runtime socket owned by another user', async () => {
    const socket = path.join(await temporary(), 'docker.sock');
    const server = http.createServer();
    await new Promise<void>((resolve) => server.listen(socket, resolve));
    closers.push(() => new Promise<void>((resolve) => server.close(() => resolve())));
    const env = { DOCKER_HOST: `unix://${socket}` };
    await expect(assertRuntimeSocketOwner(env)).resolves.toBeUndefined();
    await expect(assertRuntimeSocketOwner(env, 1 + process.getuid!())).rejects.toThrow('belongs');
  });
});
