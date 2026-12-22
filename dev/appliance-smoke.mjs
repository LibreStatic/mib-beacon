/**
 * End-to-end check of the server appliance: runs the README deployment steps with real
 * images, then signs in, runs SNMP operations through a tenant worker, receives a trap,
 * and verifies recovery from a killed worker and a restarted control plane.
 *
 *   node dev/appliance-smoke.mjs rootless|rootful
 *
 * The container CLI follows DOCKER_HOST. Pass --keep to leave the deployment running.
 */
/* global fetch, setTimeout, clearTimeout */
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import snmp from 'net-snmp';
// The hoisted copy may be a CommonJS release, so only the default import is portable.
import WebSocket from 'ws';

const mode = process.argv[2] ?? 'rootless';
const keep = process.argv.includes('--keep');
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const project = process.env.APPLIANCE_PROJECT ?? 'mibbeacon-smoke';
const port = process.env.MIB_BEACON_SERVER_PORT ?? '8899';
const trapPort = Number(process.env.APPLIANCE_TRAP_PORT ?? 11620);
const work = mkdtempSync(path.join(process.env.APPLIANCE_WORK_PARENT ?? os.homedir(), '.smoke-'));
const origin = process.env.MIB_BEACON_ALLOWED_ORIGINS?.split(',')[0] ?? 'https://beacon.example.lan';
const base = `http://127.0.0.1:${port}`;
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
let cookie = '';
let csrf = '';
const request = async (method, route, body) => {
  const response = await fetch(`${base}${route}`, {
    method,
    headers: { 'content-type': 'application/json', origin, cookie, 'x-csrf-token': csrf },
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
      settle({ ok: false, error: { code: 'CLOSED', message: `socket closed (${state.closeCode})` } });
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

const workerOf = (tenantId) =>
  docker('ps', '-q', '--filter', `label=io.mibbeacon.tenant-id=${tenantId}`);

async function run() {
  prepare();
  compose('up', '-d', '--build', '--wait');
  check((await fetch(`${base}/%`)).status === 400, 'malformed percent escape answers 400');
  check((await fetch(`${base}/api/v1/health`)).status === 200, 'server survives it');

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

  if (keep) console.log(`deployment left running; details in ${work}/session.json`);
}

function cleanup() {
  const quietly = (step) => {
    try {
      step();
    } catch {
      // Nothing to remove.
    }
  };
  quietly(() => docker('rm', '-f', `${project}-snmpd`, `${project}-registry`));
  quietly(() => compose('down', '-v'));
  quietly(() => {
    // Only this deployment's tenant; other appliances may share the daemon.
    const workers = docker('ps', '-aq', '--filter', `label=io.mibbeacon.tenant-id=${tenantId}`);
    if (workers) docker('rm', '-f', ...workers.split('\n'));
  });
  quietly(() => {
    const networks = docker('network', 'ls', '-q', '--filter', `name=${project}-workers`);
    if (networks) docker('network', 'rm', ...networks.split('\n'));
  });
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
