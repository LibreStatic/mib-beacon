/**
 * End-to-end check of the server appliance: runs the README deployment steps with real
 * images, then signs in, runs SNMP operations through a tenant worker, receives a trap,
 * and verifies recovery from a killed worker and a restarted control plane.
 *
 *   node dev/appliance-smoke.mjs rootless|rootful [--upgrade-from=<git ref>]
 *
 * It then drills the operations guide: hardening, encrypted backup of the running
 * appliance, failure cases, rehearsal, an interrupted and a real restore, rollback,
 * a single-tenant restore, key rotation, and disaster recovery onto an empty install.
 * With --upgrade-from it first deploys that revision and upgrades it to this one. The
 * oldest release whose images build is 825c0bb; a revision with the current schema
 * exercises the in-place adoption of its volumes instead.
 *
 * The drill runs three tenants and a second appliance on the same daemon, which restores
 * a backup of the first and must not touch any of its containers or volumes.
 *
 * The container CLI follows DOCKER_HOST. Pass --keep to leave the deployment running.
 */
/* global fetch, setTimeout, clearTimeout */
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateX25519Identity, identityToRecipient } from 'age-encryption';
import snmp from 'net-snmp';
// The hoisted copy may be a CommonJS release, so only the default import is portable.
import WebSocket from 'ws';

const mode = process.argv[2] ?? 'rootless';
const keep = process.argv.includes('--keep');
const upgradeFrom = process.argv.find((value) => value.startsWith('--upgrade-from='))?.slice(15);
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Reassigned while a second appliance is driven on the same daemon.
let project = process.env.APPLIANCE_PROJECT ?? 'mibbeacon-smoke';
let port = process.env.MIB_BEACON_SERVER_PORT ?? '8899';
const trapPort = Number(process.env.APPLIANCE_TRAP_PORT ?? 11620);
const work = mkdtempSync(path.join(process.env.APPLIANCE_WORK_PARENT ?? os.homedir(), '.smoke-'));
const origin =
  process.env.MIB_BEACON_ALLOWED_ORIGINS?.split(',')[0] ?? 'https://beacon.example.lan';
let base = `http://127.0.0.1:${port}`;
/** The ID of the appliance being driven; empty while an older release, which has none, is. */
let applianceId = '';
/** Set while the second appliance exists, so that a failure still removes it. */
let secondAppliance = '';
const password = randomBytes(18).toString('base64url');

const env = { ...process.env };
const sh = (command, args, options = {}) =>
  execFileSync(command, args, {
    cwd: repo,
    env,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
    maxBuffer: 64 * 1024 * 1024,
    ...options,
  }).trim();
const docker = (...args) => sh('docker', args);
const files = ['-f', 'compose.yml', ...(mode === 'rootful' ? ['-f', 'compose.rootful.yml'] : [])];
const compose = (...args) => docker('compose', '-p', project, ...files, ...args);
const check = (condition, label) => {
  if (!condition) throw new Error(`failed: ${label}`);
  console.log(`ok: ${label}`);
};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(probe, label, timeoutMs = 90_000) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await Promise.resolve()
      .then(probe)
      .catch(() => undefined);
    if (value) return value;
    if (Date.now() > deadline) throw new Error(`timed out: ${label}`);
    await sleep(500);
  }
}

function prepare() {
  const config = path.join(work, 'config');
  const ipcRoot = path.join(work, 'worker-ipc');
  mkdirSync(config, { mode: 0o700 });
  const keyFile = path.join(config, 'secret.key');
  writeFileSync(keyFile, `${randomBytes(32).toString('base64')}\n`, { mode: 0o600 });
  if (mode === 'rootful') {
    sh('sudo', ['chown', '1000:1000', keyFile]);
    sh('sudo', ['install', '-d', '-o', '1000', '-g', '10001', '-m', '750', ipcRoot]);
    env.MIB_BEACON_RUNTIME_SOCKET ??= '/var/run/docker.sock';
    env.DOCKER_GID = String(statSync(env.MIB_BEACON_RUNTIME_SOCKET).gid);
  } else {
    mkdirSync(ipcRoot, { mode: 0o700 });
    env.MIB_BEACON_RUNTIME_SOCKET ??= env.DOCKER_HOST?.replace(/^unix:\/\//, '');
  }
  Object.assign(env, {
    MIB_BEACON_SERVER_SECRET_KEY_FILE: keyFile,
    MIB_BEACON_WORKER_IPC_ROOT: ipcRoot,
    MIB_BEACON_SERVER_PORT: port,
    MIB_BEACON_SERVER_TRUSTED_TLS_PROXY: 'true',
    MIB_BEACON_ALLOWED_ORIGINS: env.MIB_BEACON_ALLOWED_ORIGINS ?? origin,
    MIB_BEACON_WORKER_NETWORK: `${project}-workers`,
    MIB_BEACON_BOOTSTRAP: '1',
  });
  const workerTag = `${project}-worker`;
  if (!env.MIB_BEACON_WORKER_IMAGE) {
    docker('build', '-f', 'apps/server/Dockerfile.worker', '-t', workerTag, '.');
    let reference = docker(
      'image',
      'inspect',
      workerTag,
      '--format',
      '{{if .RepoDigests}}{{index .RepoDigests 0}}{{end}}',
    );
    if (!reference) {
      // Without the containerd image store only a registry assigns a digest.
      docker(
        'run',
        '-d',
        '--name',
        `${project}-registry`,
        '-p',
        '127.0.0.1:5055:5000',
        'registry:2',
      );
      docker('tag', workerTag, `127.0.0.1:5055/${workerTag}`);
      docker('push', `127.0.0.1:5055/${workerTag}`);
      reference = docker(
        'image',
        'inspect',
        `127.0.0.1:5055/${workerTag}`,
        '--format',
        '{{index .RepoDigests 0}}',
      );
    }
    env.MIB_BEACON_WORKER_IMAGE = reference;
  }
}

let tenantId = '';
/** Every tenant this run creates, so that cleanup removes exactly their resources. */
const tenantIds = new Set();
let cookie = '';
let csrf = '';
const request = async (method, route, body) => {
  const response = await fetch(`${base}${route}`, {
    method,
    headers: {
      'content-type': 'application/json',
      origin,
      cookie,
      'x-csrf-token': csrf,
      // The server is restarted often; a pooled connection to the old one fails.
      connection: 'close',
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const cookies = response.headers.getSetCookie().map((value) => value.split(';')[0]);
  if (cookies.length) {
    cookie = cookies.join('; ');
    csrf = cookies.find((value) => value.startsWith('mib_csrf='))?.slice(9) ?? '';
  }
  return response;
};

/** Connects the engine socket the way the web client does. */
async function connect(tenantId) {
  const socket = new WebSocket(
    `ws://127.0.0.1:${port}/api/v1/tenants/${tenantId}/engine/socket`,
    ['mibbeacon.v1', `mibbeacon.csrf.${csrf}`],
    { headers: { cookie, origin } },
  );
  const pending = new Map();
  const state = { closeCode: 0, ready: false };
  socket.on('error', () => undefined);
  socket.on('close', (code) => {
    state.closeCode = code || 1006;
    for (const settle of pending.values())
      settle({
        ok: false,
        error: { code: 'CLOSED', message: `socket closed (${state.closeCode})` },
      });
  });
  socket.on('message', (raw) => {
    const message = JSON.parse(raw.toString());
    if (message.type === 'ready') state.ready = true;
    if (message.type === 'result') pending.get(message.id)?.(message.result);
  });
  await until(() => {
    if (state.closeCode) throw new Error('closed');
    return state.ready;
  }, 'engine socket ready');
  let id = 0;
  const call = (method, ...args) =>
    new Promise((resolve, reject) => {
      id += 1;
      const timer = setTimeout(() => reject(new Error(`no reply to ${method}`)), 60_000);
      pending.set(id, (result) => {
        clearTimeout(timer);
        if (result.ok) resolve(result.value);
        else reject(new Error(`${method}: ${result.error.code} ${result.error.message}`));
      });
      socket.send(JSON.stringify({ type: 'call', id, method, args }));
    });
  return { socket, state, call };
}
const connectWhenAvailable = (tenantId) =>
  until(() => connect(tenantId), 'tenant worker available', 120_000);

const labelled = (command, tenantId, appliance) =>
  docker(
    ...command,
    '--filter',
    `label=io.mibbeacon.tenant-id=${tenantId}`,
    ...(appliance ? ['--filter', `label=io.mibbeacon.appliance=${appliance}`] : []),
  )
    .split('\n')
    .filter(Boolean);
const workerOf = (tenantId) => labelled(['ps', '-q'], tenantId, applianceId).join('\n');
/** Every tenant volume on the daemon that belongs to a tenant of this run. */
const tenantVolumes = () =>
  [...tenantIds].flatMap((id) => labelled(['volume', 'ls', '-q'], id)).sort();
const readApplianceId = () =>
  JSON.parse(compose('exec', '-T', 'mibbeacon-server', 'cat', '/data/appliance.json')).id;
const addTenant = async (slug) => {
  const response = await request('POST', '/api/v1/tenants', { slug, name: slug });
  check(response.status === 201, `tenant "${slug}" created`);
  const id = (await response.json()).tenant.id;
  tenantIds.add(id);
  await addAgent(id, 'Lab agent');
  return id;
};

// --- operations drill ---------------------------------------------------------------

const projectArgs = () => ['compose', '-p', project, ...files];
const cli = (...args) =>
  JSON.parse(compose('exec', '-T', 'mibbeacon-server', 'node', 'dist/cli.cjs', ...args));
let identityFile = '';
let recipient = '';

function writeIdentity(name, identity) {
  const file = path.join(work, 'config', name);
  writeFileSync(file, `${identity}\n`, { mode: 0o600 });
  // From here on this script may be unable to read or replace the file.
  if (mode === 'rootful') sh('sudo', ['chown', '1000:1000', file]);
  return file;
}
async function createIdentity() {
  const identity = await generateX25519Identity();
  recipient = await identityToRecipient(identity);
  identityFile = writeIdentity('backup-identity.txt', identity);
}

/** A one-off maintenance container with the server's configuration and volumes. */
function offlineArgs(args, extra = []) {
  return [
    ...projectArgs(),
    'run',
    '--rm',
    '--no-deps',
    '-T',
    '-v',
    `${identityFile}:/run/backup-identity:ro`,
    ...extra,
    'mibbeacon-server',
    'node',
    'dist/cli.cjs',
    ...args,
  ];
}
function offline(args, extra) {
  const result = spawnSync('docker', offlineArgs(args, extra), {
    cwd: repo,
    env,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  return { status: result.status, out: result.stdout, err: result.stderr };
}
function succeed(args, extra) {
  const result = offline(args, extra);
  if (result.status !== 0) throw new Error(`${args[0]} failed: ${result.err}`);
  return JSON.parse(result.out);
}
function refused(args, pattern, label, extra) {
  const result = offline(args, extra);
  if (result.status === 0 || !pattern.test(result.err))
    throw new Error(`failed: ${label}: ${result.status} ${result.err.slice(-600)}`);
  console.log(`ok: ${label}`);
}

async function signIn(admin) {
  cookie = '';
  csrf = '';
  const response = await until(
    async () => {
      const result = await request('POST', '/api/v1/auth/login', admin);
      return result.status === 200 ? result : undefined;
    },
    'sign in',
    60_000,
  );
  return response;
}
const stopServer = () => compose('stop', 'mibbeacon-server');
const startServer = () => compose('up', '-d', '--no-build', '--wait');
const snmpAddress = () =>
  docker(
    'inspect',
    `${project}-snmpd`,
    '--format',
    '{{range .NetworkSettings.Networks}}{{.IPAddress}} {{end}}',
  ).split(' ')[0];

function attachSnmpAgent(id) {
  const network = docker(
    'inspect',
    workerOf(id),
    '--format',
    '{{range $name, $_ := .NetworkSettings.Networks}}{{$name}}{{end}}',
  );
  spawnSync('docker', ['rm', '-f', `${project}-snmpd`], { env });
  docker('run', '-d', '--name', `${project}-snmpd`, '--network', network, `${project}-snmpd`);
}
/** Reads a device with the stored community, which proves the restored secrets. */
async function readsDevice(id, label) {
  const engine = await connectWhenAvailable(id);
  attachSnmpAgent(id);
  const agents = await engine.call('agents.list');
  const agent = agents.find((item) => item.name === 'Lab agent');
  await engine.call('agents.update', agent.id, {
    profile: { name: agent.name, host: snmpAddress(), version: 'v2c' },
  });
  const varbinds = await until(
    () => engine.call('ops.get', { agentId: agent.id, oids: ['1.3.6.1.2.1.1.1.0'] }),
    label,
    60_000,
  );
  check(varbinds.length === 1, label);
  engine.socket.close();
  return agents.map((item) => item.name);
}
const agentNames = async (id) => {
  const engine = await connectWhenAvailable(id);
  const agents = await engine.call('agents.list');
  engine.socket.close();
  return agents.map((item) => item.name);
};
const addAgent = async (id, name) => {
  const engine = await connectWhenAvailable(id);
  await engine.call('agents.create', {
    profile: { name, host: '192.0.2.10', version: 'v2c' },
    secrets: { community: 'public' },
  });
  engine.socket.close();
};

function hardening(id) {
  const inspect = (container) => JSON.parse(docker('inspect', container))[0];
  const control = inspect(compose('ps', '-q', 'mibbeacon-server'));
  const worker = inspect(workerOf(id));
  for (const [label, item] of [
    ['control', control],
    ['worker', worker],
  ]) {
    check(item.HostConfig.ReadonlyRootfs, `${label} root filesystem is read-only`);
    check(item.HostConfig.CapDrop.includes('ALL'), `${label} drops every capability`);
    check(
      item.HostConfig.SecurityOpt.some((value) => value.startsWith('no-new-privileges')),
      `${label} cannot gain privileges`,
    );
    check(
      !item.HostConfig.Privileged && item.HostConfig.PidMode !== 'host',
      `${label} is confined`,
    );
  }
  check(
    worker.Mounts.map((mount) => mount.Destination)
      .sort()
      .join() === '/run/mibbeacon,/tenant',
    'worker mounts only its tenant volume and IPC directory',
  );
  // Runs inside the worker, as a hostile shell action would.
  const probe = docker(
    'exec',
    workerOf(id),
    'sh',
    '-c',
    'for p in /data /backups /var/run/docker.sock /run/secrets; do [ -e "$p" ] && echo "$p"; done; ls /run/mibbeacon; touch /app/x 2>/dev/null && echo writable; true',
  );
  check(probe === 'worker.sock', 'a command in a worker sees no control data, socket, or secret');
}

async function drill(admin) {
  await createIdentity();
  docker('image', 'inspect', `${project}-snmpd`);
  await signIn(admin);
  const otherId = await addTenant('other');
  await addTenant('third');
  await connectWhenAvailable(tenantId).then((engine) => engine.socket.close());
  hardening(tenantId);

  const generated = offline(['list'], ['-e', 'MIB_BEACON_SERVER_GENERATE_SECRET_KEY=true']);
  check(generated.status === 0, 'maintenance commands run in one-off containers');
  const refusal = spawnSync(
    'docker',
    [
      ...projectArgs(),
      'run',
      '--rm',
      '--no-deps',
      '-T',
      '-e',
      'MIB_BEACON_SERVER_GENERATE_SECRET_KEY=true',
      'mibbeacon-server',
    ],
    { cwd: repo, env, encoding: 'utf8' },
  );
  check(
    refusal.status !== 0 && /refuses a generated master key/.test(refusal.stderr + refusal.stdout),
    'production refuses a generated master key',
  );

  // Backup while the appliance keeps writing, with a worker quota that two tenants fill,
  // so the third can only be backed up through the reserved maintenance slot.
  env.MIB_BEACON_MAX_ACTIVE_WORKERS = '2';
  compose('up', '-d', '--no-build', '--wait');
  await signIn(admin);
  const holder = await connectWhenAvailable(otherId);
  const writer = await connectWhenAvailable(tenantId);
  let writing = true;
  let written = 0;
  const writes = (async () => {
    while (writing) {
      written += 1;
      await writer.call('agents.create', {
        profile: { name: `live-${written}`, host: '192.0.2.10', version: 'v2c' },
        secrets: { community: 'public' },
      });
      await sleep(50);
    }
  })();
  await sleep(500);
  const backup = await new Promise((resolve, reject) => {
    const child = spawn(
      'docker',
      [
        ...projectArgs(),
        'exec',
        '-T',
        'mibbeacon-server',
        'node',
        'dist/cli.cjs',
        'backup',
        '--recipient',
        recipient,
      ],
      { cwd: repo, env },
    );
    let out = '';
    let err = '';
    child.stdout.on('data', (chunk) => (out += chunk));
    child.stderr.on('data', (chunk) => (err += chunk));
    child.on('close', (status) =>
      status === 0 ? resolve(JSON.parse(out)) : reject(new Error(`backup failed: ${err}`)),
    );
  });
  writing = false;
  await writes;
  writer.socket.close();
  holder.socket.close();
  check(
    backup.tenants === 3 && written > 1,
    `backup of three tenants of the running appliance with a full worker quota (${written} writes)`,
  );
  delete env.MIB_BEACON_MAX_ACTIVE_WORKERS;
  const archive = path.basename(backup.path);
  compose(
    'exec',
    '-T',
    'mibbeacon-server',
    'sh',
    '-c',
    `cd /backups && sha256sum -c ${archive}.sha256`,
  );
  check(true, 'archive checksum file matches');
  const tenantArchive = path.basename(
    cli('backup', '--recipient', recipient, '--tenant', tenantId).path,
  );
  await addAgent(tenantId, 'after-backup');
  const masterKey = ['--new-master-key-file', '/run/secrets/mibbeacon-server-key'];
  const restore = (name, ...more) => [
    'restore',
    '--archive',
    name,
    '--identity-file',
    '/run/backup-identity',
    ...more,
  ];
  refused(restore(archive, ...masterKey), /LOCKED/, 'restore is refused while the server runs');
  stopServer();

  // Failures, none of which may change anything.
  const damage = (script) =>
    sh('docker', [
      ...projectArgs(),
      'run',
      '--rm',
      '--no-deps',
      '-T',
      'mibbeacon-server',
      'node',
      '-e',
      script,
    ]);
  damage(
    `const fs=require('fs');const b=fs.readFileSync('/backups/${archive}');fs.writeFileSync('/backups/truncated.mbbak',b.subarray(0,b.length-100));b[b.length>>1]^=1;fs.writeFileSync('/backups/tampered.mbbak',b)`,
  );
  for (const [name, label] of [
    ['truncated.mbbak', 'a truncated archive is refused'],
    ['tampered.mbbak', 'an altered archive is refused'],
  ])
    refused(restore(name, ...masterKey), /CORRUPT/, label);
  const goodIdentityFile = identityFile;
  identityFile = writeIdentity('other-identity.txt', await generateX25519Identity());
  refused(restore(archive, ...masterKey), /WRONG_KEY/, 'another identity cannot open the archive');
  identityFile = goodIdentityFile;
  const tiny = `${project}-tiny`;
  docker(
    'volume',
    'create',
    '--opt',
    'type=tmpfs',
    '--opt',
    'device=tmpfs',
    '--opt',
    'o=size=64k',
    tiny,
  );
  refused(['backup', '--recipient', recipient], /NO_SPACE/, 'a full disk fails the backup', [
    '-v',
    `${tiny}:/tiny`,
    '-e',
    'MIB_BEACON_BACKUP_DIR=/tiny',
  ]);
  docker('volume', 'rm', tiny);

  const rehearsal = succeed([
    'rehearse',
    '--archive',
    archive,
    '--identity-file',
    '/run/backup-identity',
    ...masterKey,
  ]);
  check(
    rehearsal.tenants.length === 3 && rehearsal.tenants.every((tenant) => tenant.secrets > 0),
    'rehearsal starts every tenant and decrypts their secrets',
  );

  // Kill the restore once it has started to build the new data.
  const name = `${project}-interrupted`;
  await new Promise((resolve) => {
    const child = spawn('docker', offlineArgs(restore(archive, ...masterKey), ['--name', name]), {
      cwd: repo,
      env,
    });
    let killed = false;
    child.stderr.on('data', (chunk) => {
      if (!killed && String(chunk).includes('phase: tenant-restored')) {
        killed = true;
        spawnSync('docker', ['kill', name], { env });
      }
    });
    child.on('close', (status) => {
      check(killed && status !== 0, 'restore killed in the middle');
      resolve();
    });
  });
  spawnSync('docker', ['rm', '-f', name], { env });
  startServer();
  await signIn(admin);
  check(
    (await agentNames(tenantId)).includes('after-backup'),
    'the interrupted restore left the installation unchanged',
  );

  stopServer();
  const restored = succeed(restore(archive, ...masterKey));
  check(restored.tenants.length === 3 && restored.sessionsRevoked > 0, 'full restore switched');
  startServer();
  check((await request('GET', '/api/v1/me')).status === 401, 'earlier sessions are invalid');
  await signIn(admin);
  const names = await readsDevice(tenantId, 'SNMP GET works with the restored community');
  check(!names.includes('after-backup'), 'data is as it was at the backup');

  stopServer();
  succeed(['rollback']);
  startServer();
  await signIn(admin);
  check(
    (await agentNames(tenantId)).includes('after-backup'),
    'rollback returns the replaced data',
  );
  await resumesWithoutSignIn(admin);

  stopServer();
  const single = succeed(restore(tenantArchive));
  const [copy] = single.tenants;
  tenantIds.add(copy.id);
  check(copy.id !== tenantId && copy.secrets > 0, 'single tenant restored under a new ID and key');
  startServer();
  await signIn(admin);
  await readsDevice(copy.id, 'SNMP GET works for the restored tenant copy');

  await secondApplianceDrill(admin, archive);

  // Disaster recovery: every volume and the old master key are gone.
  const saved = path.join(work, 'offsite');
  mkdirSync(saved);
  docker('cp', `${compose('ps', '-q', 'mibbeacon-server')}:/backups/${archive}`, saved);
  removeDeployment();
  const newKey = env.MIB_BEACON_SERVER_SECRET_KEY_FILE + '.new';
  writeFileSync(newKey, `${randomBytes(32).toString('base64')}\n`, { mode: 0o600 });
  if (mode === 'rootful') sh('sudo', ['chown', '1000:1000', newKey]);
  env.MIB_BEACON_SERVER_SECRET_KEY_FILE = newKey;
  env.MIB_BEACON_BOOTSTRAP = '0';
  applianceId = '';
  deliverArchive(saved, archive);
  const recovered = succeed(restore(archive, ...masterKey));
  check(recovered.tenants.length === 3, 'restore into an empty installation with a new master key');
  startServer();
  applianceId = readApplianceId();
  await signIn(admin);
  await readsDevice(tenantId, 'SNMP GET works after disaster recovery');

  // Master key rotation.
  stopServer();
  const rotated = newKey + '2';
  writeFileSync(rotated, `${randomBytes(32).toString('base64')}\n`, { mode: 0o600 });
  if (mode === 'rootful') sh('sudo', ['chown', '1000:1000', rotated]);
  succeed(
    ['rotate-master-key', '--new-master-key-file', '/run/rotated-key'],
    ['-v', `${rotated}:/run/rotated-key:ro`],
  );
  env.MIB_BEACON_SERVER_SECRET_KEY_FILE = rotated;
  // Compose keeps the old secret mount unless the container is recreated.
  compose('up', '-d', '--no-build', '--force-recreate', '--wait');
  await signIn(admin);
  await readsDevice(tenantId, 'SNMP GET works after rotating the master key');
}

/** A restart must continue polling before anybody opens the tenant. */
async function resumesWithoutSignIn(admin) {
  await readsDevice(tenantId, 'SNMP GET works before the restart');
  const engine = await connectWhenAvailable(tenantId);
  const agent = (await engine.call('agents.list')).find((item) => item.name === 'Lab agent');
  const series = await engine.call('tools.polls.create', {
    name: 'uptime',
    agentId: agent.id,
    oid: '1.3.6.1.2.1.1.3.0',
    intervalMs: 2_000,
    mode: 'raw',
  });
  engine.socket.close();

  stopServer();
  const restartedAt = Date.now();
  startServer();
  await until(
    () => [...tenantIds].every((id) => workerOf(id) !== ''),
    'every tenant worker starts with the server',
  );
  attachSnmpAgent(tenantId);
  await sleep(15_000);
  const signedInAt = Date.now();
  await signIn(admin);
  const reopened = await connectWhenAvailable(tenantId);
  const samples = await reopened.call('tools.polls.samples', series.id);
  await reopened.call('tools.polls.remove', series.id);
  reopened.socket.close();
  check(
    samples.some((item) => item.sampledAt > restartedAt && item.sampledAt < signedInAt),
    'polling continues after a restart without a sign-in',
  );
}

/** Puts a copied archive into the backup volume of an appliance that has never run. */
function deliverArchive(saved, archive) {
  compose('create', '--no-build', 'mibbeacon-server');
  docker(
    'cp',
    path.join(saved, archive),
    `${compose('ps', '-aq', 'mibbeacon-server')}:/backups/${archive}`,
  );
  // A copied file keeps the sender's uid; give it to the appliance's own user.
  docker(
    'run',
    '--rm',
    '--user',
    '0',
    '-v',
    `${project}_mibbeacon-server-backups:/backups`,
    `${project}-mibbeacon-server`,
    'chown',
    mode === 'rootful' ? '1000:1000' : '0:0',
    `/backups/${archive}`,
  );
}

/**
 * A second appliance on the same daemon restores a backup of the first, which keeps
 * running. Both hold tenants with the same IDs; neither may touch the other's resources.
 */
async function secondApplianceDrill(admin, archive) {
  const first = {
    project,
    port,
    base,
    id: applianceId,
    env: { ...env },
  };
  const saved = path.join(work, 'second');
  mkdirSync(saved);
  docker('cp', `${compose('ps', '-q', 'mibbeacon-server')}:/backups/${archive}`, saved);
  await signIn(admin);
  const running = await connectWhenAvailable(tenantId);
  const before = await running.call('agents.list');
  const firstWorker = workerOf(tenantId);
  const firstVolumes = tenantVolumes();

  project = `${first.project}-b`;
  port = String(Number(first.port) + 1);
  base = `http://127.0.0.1:${port}`;
  secondAppliance = project;
  const ipcRoot = path.join(work, 'worker-ipc-b');
  if (mode === 'rootful')
    sh('sudo', ['install', '-d', '-o', '1000', '-g', '10001', '-m', '750', ipcRoot]);
  else mkdirSync(ipcRoot, { mode: 0o700 });
  Object.assign(env, {
    MIB_BEACON_SERVER_PORT: port,
    MIB_BEACON_WORKER_IPC_ROOT: ipcRoot,
    MIB_BEACON_WORKER_NETWORK: `${project}-workers`,
    MIB_BEACON_WORKER_TRAP_PORTS: '',
    MIB_BEACON_BOOTSTRAP: '0',
  });
  docker('tag', `${first.project}-mibbeacon-server`, `${project}-mibbeacon-server`);
  deliverArchive(saved, archive);
  const options = [
    '--archive',
    archive,
    '--identity-file',
    '/run/backup-identity',
    '--new-master-key-file',
    '/run/secrets/mibbeacon-server-key',
  ];
  succeed(['rehearse', ...options]);
  succeed(['restore', ...options]);
  startServer();
  applianceId = readApplianceId();
  check(applianceId !== first.id, 'the second appliance has an identity of its own');
  await signIn(admin);
  await addAgent(tenantId, 'only-on-second');
  check(workerOf(tenantId) !== '', 'the second appliance runs a worker for the same tenant');
  check(
    labelled(['ps', '-q'], tenantId, first.id).join('\n') === firstWorker,
    'the worker of the first appliance was not replaced or removed',
  );
  const secondVolumes = [...tenantIds].flatMap((id) =>
    labelled(['volume', 'ls', '-q'], id, applianceId),
  );
  check(
    secondVolumes.length === 3 && !secondVolumes.some((name) => firstVolumes.includes(name)),
    'the second appliance uses volumes of its own',
  );

  // Cleanup on the restored appliance, then the loss of one of its own volumes.
  stopServer();
  succeed(['cleanup', '--keep', '0']);
  check(
    firstVolumes.every((name) => tenantVolumes().includes(name)),
    'cleanup on the second appliance removed nothing of the first',
  );
  const [lost] = labelled(['volume', 'ls', '-q'], tenantId, applianceId);
  docker(...projectArgs(), 'rm', '-f', 'mibbeacon-server');
  for (const worker of labelled(['ps', '-aq'], tenantId, applianceId)) docker('rm', '-f', worker);
  docker('volume', 'rm', lost);
  refused(
    ['backup', '--recipient', recipient],
    /is missing/,
    'a backup fails loudly when a tenant volume is missing',
  );
  check(!tenantVolumes().includes(lost), 'no empty volume took its place');
  removeDeployment(applianceId);
  secondAppliance = '';

  project = first.project;
  port = first.port;
  base = first.base;
  applianceId = first.id;
  Object.assign(env, first.env);
  check(
    !running.state.closeCode &&
      (await running.call('agents.list')).map((agent) => agent.name).join() ===
        before.map((agent) => agent.name).join(),
    'the first appliance kept serving unchanged data',
  );
  running.socket.close();
  check(
    tenantVolumes().join() === firstVolumes.join(),
    'every volume of the first appliance survived, and none of the second remains',
  );
}

/** Deploys an earlier revision, upgrades its data to this one, and rolls back. */
async function upgradeDrill() {
  const old = path.join(work, 'old');
  mkdirSync(old);
  sh('sh', ['-c', 'git archive "$1" | tar -x -C "$2"', 'sh', upgradeFrom, old]);
  const oldWorker = `${project}-old-worker`;
  docker('build', '-f', path.join(old, 'apps/server/Dockerfile.worker'), '-t', oldWorker, old);
  const current = env.MIB_BEACON_WORKER_IMAGE;
  const previous = docker('image', 'inspect', oldWorker, '--format', '{{index .RepoDigests 0}}');
  const controlImage = `${project}-mibbeacon-server`;
  const oldCompose = (...args) =>
    docker(
      'compose',
      '-p',
      project,
      '--project-directory',
      old,
      '-f',
      path.join(old, 'compose.yml'),
      ...args,
    );

  env.MIB_BEACON_WORKER_IMAGE = previous;
  oldCompose('up', '-d', '--build', '--wait');
  docker('tag', controlImage, `${project}-old-control`);
  const { token } = JSON.parse(
    oldCompose('exec', '-T', 'mibbeacon-server', 'cat', '/data/bootstrap.token'),
  );
  const admin = { username: 'admin', password };
  let response = await request('POST', '/setup/bootstrap', {
    token,
    ...admin,
    displayName: 'Administrator',
  });
  check(response.status === 201, 'old release: administrator created');
  await signIn(admin);
  response = await request('POST', '/api/v1/tenants', { slug: 'lab', name: 'Lab' });
  const id = (await response.json()).tenant.id;
  tenantId = id;
  tenantIds.add(id);
  await addAgent(id, 'Lab agent');
  const others = [await addTenant('other'), await addTenant('third')];
  check(true, 'old release: three tenants with agents created');
  const oldVolumes = tenantVolumes();
  oldCompose('stop', 'mibbeacon-server');

  env.MIB_BEACON_WORKER_IMAGE = current;
  env.MIB_BEACON_BOOTSTRAP = '0';
  compose('build', 'mibbeacon-server');
  await createIdentity();
  compose('up', '-d', '--no-build', '--force-recreate');
  const needsUpgrade = await until(
    async () => {
      if (/needs an upgrade/.test(compose('logs', 'mibbeacon-server'))) return 'yes';
      return (await fetch(`${base}/api/v1/health`)).ok ? 'no' : undefined;
    },
    'the new release starts or refuses the old data',
    60_000,
  );
  stopServer();
  if (needsUpgrade === 'yes') {
    console.log('ok: new release refuses to migrate without a verified backup');
    const upgraded = succeed(['upgrade', '--identity-file', '/run/backup-identity']);
    check(
      upgraded.upgraded && upgraded.tenants === 3,
      'upgrade backed up, rehearsed, and switched',
    );
  }
  startServer();
  applianceId = readApplianceId();
  await signIn(admin);
  for (const tenant of [id, ...others])
    check((await agentNames(tenant)).includes('Lab agent'), 'data is present on the new release');
  check(
    oldVolumes.every((name) => tenantVolumes().includes(name)),
    'every volume of the old release was kept',
  );
  const added = tenantVolumes().filter((name) => !oldVolumes.includes(name));
  if (needsUpgrade === 'yes')
    check(
      added.length === 3 && added.every((name) => name.includes(`-a${applianceId}-`)),
      'the upgrade wrote new volumes named after the appliance',
    );
  else check(added.length === 0, 'the existing volumes were adopted under their old names');

  stopServer();
  if (needsUpgrade === 'yes') succeed(['rollback']);
  applianceId = '';
  env.MIB_BEACON_WORKER_IMAGE = previous;
  docker('tag', `${project}-old-control`, controlImage);
  oldCompose('up', '-d', '--no-build', '--force-recreate', '--wait');
  await signIn(admin);
  check((await agentNames(id)).includes('Lab agent'), 'previous release runs after going back');

  // The previous release adds a tenant, and this release takes over a second time.
  const late = await addTenant('late');
  const everyTenant = [id, ...others, late];
  const volumesBefore = tenantVolumes();
  oldCompose('stop', 'mibbeacon-server');
  env.MIB_BEACON_WORKER_IMAGE = current;
  compose('build', 'mibbeacon-server');
  compose('up', '-d', '--no-build', '--force-recreate');
  if (needsUpgrade === 'yes') {
    await until(
      async () => /needs an upgrade/.test(compose('logs', 'mibbeacon-server')) || undefined,
      'the new release refuses the old data again',
      60_000,
    );
    stopServer();
    const again = succeed(['upgrade', '--identity-file', '/run/backup-identity']);
    check(again.upgraded && again.tenants === 4, 'second upgrade covers all four tenants');
    startServer();
  } else await until(async () => (await fetch(`${base}/api/v1/health`)).ok, 'the server is back');
  applianceId = readApplianceId();
  await signIn(admin);
  for (const tenant of everyTenant)
    check(
      (await agentNames(tenant)).includes('Lab agent'),
      'every tenant kept its data after upgrade, rollback, new tenant, upgrade',
    );
  check(
    volumesBefore.every((name) => tenantVolumes().includes(name)),
    'no volume was removed or replaced',
  );
  removeDeployment();
  env.MIB_BEACON_WORKER_IMAGE = current;
  env.MIB_BEACON_BOOTSTRAP = '1';
  compose('build', 'mibbeacon-server');
  cookie = '';
  csrf = '';
}
async function run() {
  prepare();
  if (upgradeFrom) await upgradeDrill();
  compose('up', '-d', '--build', '--wait');
  // A pooled connection to a deployment the upgrade drill removed fails once.
  await until(async () => (await fetch(`${base}/api/v1/health`)).ok, 'server reachable');
  check((await fetch(`${base}/%`)).status === 400, 'malformed percent escape answers 400');
  check((await fetch(`${base}/api/v1/health`)).status === 200, 'server survives it');
  applianceId = readApplianceId();

  const { token } = JSON.parse(
    compose('exec', '-T', 'mibbeacon-server', 'cat', '/data/bootstrap.token'),
  );
  const admin = { username: 'admin', password };
  let response = await request('POST', '/setup/bootstrap', {
    token,
    ...admin,
    displayName: 'Administrator',
  });
  check(response.status === 201, 'first administrator created (argon2 works in the image)');
  response = await request('POST', '/api/v1/auth/login', admin);
  check(response.status === 200, 'sign in');
  response = await request('POST', '/api/v1/tenants', { slug: 'lab', name: 'Lab' });
  check(response.status === 201, 'tenant created');
  tenantId = (await response.json()).tenant.id;
  tenantIds.add(tenantId);
  if (keep)
    writeFileSync(
      path.join(work, 'session.json'),
      JSON.stringify({ base, tenantId, password, work, project }),
      { mode: 0o600 },
    );

  let engine = await connectWhenAvailable(tenantId);
  check((await engine.call('system.info')) !== undefined, 'engine reachable over the socket');
  const socketPath = path.join(env.MIB_BEACON_WORKER_IPC_ROOT, tenantId, 'worker.sock');
  // Under a rootful daemon the IPC tree belongs to the container users.
  const modeOf = (file) =>
    mode === 'rootful'
      ? sh('sudo', ['stat', '-c', '%a', file])
      : (statSync(file).mode & 0o7777).toString(8);
  check(modeOf(socketPath) === '660', 'worker socket has mode 0660');
  check(modeOf(path.dirname(socketPath)) === '2770', 'IPC directory has mode 2770');

  const worker = workerOf(tenantId);
  const network = docker(
    'inspect',
    worker,
    '--format',
    '{{range $name, $_ := .NetworkSettings.Networks}}{{$name}}{{end}}',
  );
  check(network.endsWith(tenantId), 'worker sits on its own network');

  docker('build', '-t', `${project}-snmpd`, 'dev/snmpd');
  docker('run', '-d', '--name', `${project}-snmpd`, '--network', network, `${project}-snmpd`);
  const host = docker(
    'inspect',
    `${project}-snmpd`,
    '--format',
    '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}',
  );
  const createAgent = (name, address) =>
    engine.call('agents.create', {
      profile: { name, host: address, version: 'v2c' },
      secrets: { community: 'public' },
    });
  const read = (agentId) => engine.call('ops.get', { agentId, oids: ['1.3.6.1.2.1.1.1.0'] });
  const agent = await createAgent('Lab agent', host);
  const varbinds = await read(agent.id);
  check(varbinds.length === 1, 'SNMP GET through the tenant worker returns sysDescr');

  docker('kill', worker);
  await until(() => engine.state.closeCode, 'socket closes after the worker dies', 30_000);
  check(engine.state.closeCode === 4503, 'clients are told the worker was lost');
  engine = await connectWhenAvailable(tenantId);
  check(workerOf(tenantId) !== worker, 'a replacement worker was started');
  try {
    docker('network', 'connect', network, `${project}-snmpd`);
  } catch {
    // The network outlived the worker because the SNMP agent was still attached.
  }
  const address = docker(
    'inspect',
    `${project}-snmpd`,
    '--format',
    '{{range .NetworkSettings.Networks}}{{.IPAddress}} {{end}}',
  ).split(' ')[0];
  const again = await createAgent('Lab agent after recovery', address);
  check((await read(again.id)).length === 1, 'SNMP GET works after recovery');

  env.MIB_BEACON_BOOTSTRAP = '0';
  env.MIB_BEACON_WORKER_TRAP_PORTS = `${tenantId}=${trapPort}`;
  compose('up', '-d', '--wait');
  check((await request('GET', '/setup/bootstrap')).status === 410, 'bootstrap is closed');
  engine = await connectWhenAvailable(tenantId);
  check(
    (await engine.call('agents.list')).some((item) => item.id === agent.id),
    'tenant data survives a control plane restart',
  );
  check(workerOf(tenantId).split('\n').length === 1, 'no orphan worker remains after the restart');
  await engine.call('traps.startReceiver', { port: trapPort });
  const session = snmp.createSession('127.0.0.1', 'public', {
    trapPort,
    version: snmp.Version2c,
  });
  await until(async () => {
    session.trap(snmp.TrapType.LinkDown, (error) => error && console.error(error.message));
    await sleep(500);
    return JSON.stringify(await engine.call('traps.list')).includes('1.3.6.1.6.3.1.1.5.3');
  }, 'trap received by the tenant worker');
  session.close();
  check(true, 'trap sent to the published port reaches the tenant');
  engine.socket.close();
  await drill(admin);

  if (keep) console.log(`deployment left running; details in ${work}/session.json`);
}

/**
 * Removes the containers, volumes, and networks of this deployment only. With `appliance`,
 * only the tenant resources carrying that ID, because another one holds the same tenants.
 */
function removeDeployment(appliance = '') {
  // Only this deployment's tenants; other appliances may share the daemon.
  const owned = (args, id) => labelled(args, id, appliance);
  spawnSync('docker', ['rm', '-f', `${project}-snmpd`], { env });
  // A running server would start the removed workers again.
  compose('stop');
  for (const id of tenantIds)
    for (const worker of owned(['ps', '-aq'], id)) docker('rm', '-f', worker);
  compose('down', '-v', '--remove-orphans');
  for (const id of tenantIds)
    for (const volume of owned(['volume', 'ls', '-q'], id)) docker('volume', 'rm', volume);
  const networks = docker('network', 'ls', '-q', '--filter', `name=${project}-workers`);
  if (networks) spawnSync('docker', ['network', 'rm', ...networks.split('\n')], { env });
}

function cleanup() {
  const quietly = (step) => {
    try {
      step();
    } catch {
      // Nothing to remove.
    }
  };
  quietly(() => docker('rm', '-f', `${project}-registry`));
  // A failure in the middle of the second appliance leaves it as the current one.
  if (secondAppliance) {
    quietly(() => removeDeployment());
    project = secondAppliance.slice(0, -2);
    applianceId = '';
  }
  quietly(() => removeDeployment());
  quietly(() =>
    mode === 'rootful' ? sh('sudo', ['rm', '-rf', work]) : rmSync(work, { recursive: true }),
  );
}

try {
  await run();
} catch (error) {
  console.error(error.message);
  try {
    console.error(compose('logs', '--no-color', '--tail', '60'));
  } catch {
    // The deployment never started.
  }
  process.exitCode = 1;
} finally {
  if (!keep) cleanup();
}
