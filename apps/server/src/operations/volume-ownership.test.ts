/**
 * Which volume holds a tenant, and which volumes an appliance may delete, against a
 * stand-in container runtime that only knows volumes.
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { chmod, copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { ControlPlaneStore } from '@mibbeacon/control-plane';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ensureDockerTenantVolume } from '../workers/docker-runtime';
import { deriveTenantVolumeName } from '../workers/tenant-volume';
import { writeVolumeRevision } from './installation';
import { createApplianceRuntime } from './runtime';
import { cleanupRollbackTargets } from './switch';

// Every runtime command starts a process: generous on a loaded host.
vi.setConfig({ testTimeout: 30_000 });

const directories: string[] = [];
afterEach(async () => {
  for (const directory of directories.splice(0))
    await rm(directory, { recursive: true, force: true });
});

const FAKE_DOCKER = `#!${process.execPath}
const fs = require('node:fs');
const state = __dirname + '/volumes.json';
const volumes = JSON.parse(fs.readFileSync(state, 'utf8'));
const args = process.argv.slice(2);
const name = args.at(-1);
const save = () => fs.writeFileSync(state, JSON.stringify(volumes));
if (args[0] === 'info') console.log('["name=rootless"]');
else if (args[1] === 'inspect' || args[1] === 'rm') {
  if (!volumes[name]) { console.error('Error: no such volume: ' + name); process.exit(1); }
  if (args[1] === 'rm') { delete volumes[name]; save(); }
  else console.log(JSON.stringify({ Name: name, Labels: volumes[name] }));
} else if (args[1] === 'create') {
  volumes[name] = Object.fromEntries(args.flatMap((arg, i) =>
    args[i - 1] === '--label' ? [arg.split('=')] : []));
  save();
}
`;

async function temporary() {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'mib-volumes-'));
  directories.push(directory);
  return directory;
}

async function daemon() {
  const directory = await temporary();
  const binary = path.join(directory, 'docker');
  const state = path.join(directory, 'volumes.json');
  await writeFile(binary, FAKE_DOCKER);
  await chmod(binary, 0o700);
  await writeFile(state, '{}');
  const env = {
    DOCKER_HOST: 'unix:///nonexistent.sock',
    MIB_BEACON_TENANT_WORKER_RUNTIME: 'docker',
    MIB_BEACON_WORKER_IMAGE: `local/worker@sha256:${'0'.repeat(64)}`,
    MIB_BEACON_WORKER_IPC_ROOT: '/tmp/mib-ipc',
    MIB_BEACON_DOCKER_BINARY: binary,
  };
  return {
    runtime: (dataDir: string) => createApplianceRuntime(env, dataDir),
    add: async (...names: string[]) => {
      const volumes = JSON.parse(await readFile(state, 'utf8')) as Record<string, object>;
      for (const name of names) volumes[name] = {};
      await writeFile(state, JSON.stringify(volumes));
    },
    list: async () => Object.keys(JSON.parse(await readFile(state, 'utf8')) as object).sort(),
    binary,
  };
}

/** A tenant that has run, in a control database. */
function addTenant(database: string, slug: string, ran = true): string {
  const store = new ControlPlaneStore(database);
  const { id } = store.createTenant({ slug, name: slug });
  if (ran) store.upsertWorkerLifecycleState({ tenantId: id, state: 'stopped', generation: 1 });
  store.close();
  return id;
}

/** Makes a database look as the release before volume records wrote it. */
function asOlderRelease(database: string) {
  const db = new DatabaseSync(database);
  db.exec('DELETE FROM control_schema_migrations WHERE id >= 6');
  db.close();
}

const mounted = (runtime: Awaited<ReturnType<typeof createApplianceRuntime>>, tenantId: string) =>
  runtime.specFor(tenantId, 0).mounts[0].source;

const applianceId = async (dataDir: string) =>
  (JSON.parse(await readFile(path.join(dataDir, 'appliance.json'), 'utf8')) as { id: string }).id;

describe('volume ownership', () => {
  it('finds every tenant after upgrade, rollback, a new tenant and another upgrade', async () => {
    const docker = await daemon();
    const dataDir = await temporary();
    const database = path.join(dataDir, 'control.db');
    const alpha = addTenant(database, 'alpha');
    asOlderRelease(database);
    expect(mounted(await docker.runtime(dataDir), alpha)).toBe(deriveTenantVolumeName(alpha));

    // Rolled back: the previous release adds a tenant, in a volume named without an ID.
    const db = new DatabaseSync(database);
    const gamma = '123e4567-e89b-42d3-a456-426614174000';
    db.prepare(
      'INSERT INTO tenants (id, slug, name, enabled, created_at, updated_at) SELECT ?, ?, ?, enabled, created_at, updated_at FROM tenants LIMIT 1',
    ).run(gamma, 'gamma', 'gamma');
    db.prepare(
      "INSERT INTO worker_lifecycle_states (tenant_id, state, generation, updated_at) VALUES (?, 'stopped', 1, 0)",
    ).run(gamma);
    db.close();

    const upgraded = await docker.runtime(dataDir);
    expect(mounted(upgraded, gamma)).toBe(deriveTenantVolumeName(gamma));
    expect(mounted(upgraded, alpha)).toBe(deriveTenantVolumeName(alpha));
  });

  it('gives a tenant that never ran a volume with its own ID', async () => {
    const docker = await daemon();
    const dataDir = await temporary();
    const beta = addTenant(path.join(dataDir, 'control.db'), 'beta', false);
    asOlderRelease(path.join(dataDir, 'control.db'));
    const runtime = await docker.runtime(dataDir);
    expect(mounted(runtime, beta)).toBe(
      deriveTenantVolumeName(beta, 0, await applianceId(dataDir)),
    );
  });

  it('refuses to start when appliance.json is lost or belongs to another appliance', async () => {
    const docker = await daemon();
    const dataDir = await temporary();
    const identity = path.join(dataDir, 'appliance.json');
    addTenant(path.join(dataDir, 'control.db'), 'alpha');
    await docker.runtime(dataDir);
    const original = await readFile(identity, 'utf8');

    await rm(identity);
    await expect(docker.runtime(dataDir)).rejects.toThrow(/appliance\.json is missing/);
    expect(existsSync(identity)).toBe(false);

    await writeFile(identity, JSON.stringify({ id: 'ffffffffffff', legacyVolumes: [] }));
    await expect(docker.runtime(dataDir)).rejects.toThrow(/belongs to appliance/);

    await writeFile(identity, original);
    await expect(docker.runtime(dataDir)).resolves.toBeDefined();
  });

  it('cleanup deletes only volumes this appliance can prove it owns', async () => {
    const docker = await daemon();
    // Restored from another appliance's backup under the old release: it only ever used r1.
    const dataDir = await temporary();
    const database = path.join(dataDir, 'control.db');
    const alpha = addTenant(database, 'alpha');
    writeVolumeRevision(database, alpha, 2);
    asOlderRelease(database);
    await copyFile(database, path.join(dataDir, 'control.db.rollback-old'));
    writeVolumeRevision(path.join(dataDir, 'control.db.rollback-old'), alpha, 1);
    await mkdir(path.join(dataDir, 'maintenance'));
    await writeFile(
      path.join(dataDir, 'maintenance', 'history.json'),
      JSON.stringify([
        {
          id: 'old',
          createdAt: 0,
          reason: 'restore',
          control: 'control.db.rollback-old',
          credentials: null,
          stamp: null,
        },
      ]),
    );
    const runtime = await docker.runtime(dataDir);
    const own = await applianceId(dataDir);
    const foreign = deriveTenantVolumeName(alpha, 0);
    const stale = deriveTenantVolumeName(alpha, 1);
    const live = deriveTenantVolumeName(alpha, 2);
    await docker.add(foreign, stale, live, deriveTenantVolumeName(alpha, 0, own));

    const store = new ControlPlaneStore(':memory:');
    const host = runtime.offlineHost(store, Buffer.alloc(32));
    const result = await cleanupRollbackTargets(dataDir, host, 0);
    await host.close();
    store.close();

    expect(await docker.list()).toEqual([foreign, live].sort());
    expect(result).toMatchObject({ removedVolumes: 2, unownedVolumes: [foreign] });
  });

  it('never creates an empty volume in place of one that holds a tenant', async () => {
    const docker = await daemon();
    const tenantId = '123e4567-e89b-42d3-a456-426614174000';
    const name = deriveTenantVolumeName(tenantId, 0, 'abcdefabcdef');
    const recorded: string[] = [];
    let expected = true;
    const ensure = () =>
      ensureDockerTenantVolume({ tenantId, generation: 1 }, name, {
        daemonTrust: 'rootless',
        dockerBinary: docker.binary,
        spawnProcess: spawn,
        runTimeoutMs: 10_000,
        stopTimeoutMs: 10_000,
        cleanupTimeoutMs: 10_000,
        killGraceMs: 1000,
        maxOutputBytes: 65_536,
        tenantVolumes: { expected: () => expected, record: (_id, volume) => recorded.push(volume) },
      });
    await expect(ensure()).rejects.toThrow(`Tenant volume ${name} is missing`);
    expect(await docker.list()).toEqual([]);
    expected = false;
    await ensure();
    expect(await docker.list()).toEqual([name]);
    expect(recorded).toEqual([name]);
  });
});
