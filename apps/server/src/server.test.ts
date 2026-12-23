/**
 * Runs the real server entry point in loopback development mode (in-process tenant
 * engines) and drives it the way the web UI does: HTTP sign-in, then the engine socket.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { totpCode } from '../../../packages/control-plane/src/totp';

const SERVER_DIR = path.resolve(import.meta.dirname, '..');
const KEY = Buffer.alloc(32, 7).toString('base64');
const PASSWORD = 'correct horse battery staple';

function freePort(): Promise<number> {
  return new Promise((resolve) => {
    const probe = createServer();
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address() as { port: number };
      probe.close(() => resolve(port));
    });
  });
}

function startServer(env: Record<string, string>): { child: ChildProcess; output: () => string } {
  let output = '';
  const child = spawn(process.execPath, ['--import', 'tsx', 'src/server.ts'], {
    cwd: SERVER_DIR,
    env: {
      PATH: process.env.PATH,
      HOME: env.MIB_BEACON_SERVER_DATA,
      MIB_BEACON_SERVER_DEV_LOCALHOST: 'true',
      MIB_BEACON_SERVER_SECRET_KEY: KEY,
      ...env,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout!.on('data', (chunk) => (output += String(chunk)));
  child.stderr!.on('data', (chunk) => (output += String(chunk)));
  return { child, output: () => output };
}

async function until(check: () => Promise<boolean> | boolean, timeoutMs = 60_000) {
  const deadline = Date.now() + timeoutMs;
  while (!(await check())) {
    if (Date.now() > deadline) throw new Error('Timed out');
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

describe('server entry point', () => {
  let dataDir: string;
  let port: number;
  let base: string;
  let server: ReturnType<typeof startServer>;
  let cookie = '';
  let csrf = '';
  let tenantId = '';

  beforeAll(async () => {
    dataDir = await mkdtemp(path.join(tmpdir(), 'mib-server-'));
    port = await freePort();
    base = `http://127.0.0.1:${port}`;
    server = startServer({
      MIB_BEACON_SERVER_DATA: dataDir,
      MIB_BEACON_SERVER_PORT: String(port),
      MIB_BEACON_BOOTSTRAP: '1',
    });
    await until(() => server.output().includes('server listening'));
  }, 90_000);

  afterAll(async () => {
    const exited = new Promise((resolve) => server.child.once('exit', resolve));
    server.child.kill('SIGTERM');
    await exited;
    await rm(dataDir, { recursive: true, force: true });
  });

  const post = (route: string, body: unknown, headers: Record<string, string> = {}) =>
    fetch(`${base}${route}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
    });
  const signedIn = () => ({ cookie, origin: base, 'x-csrf-token': csrf });
  const signIn = async (extra: Record<string, string> = {}) => {
    const response = await post('/api/v1/auth/login', {
      username: 'admin',
      password: PASSWORD,
      ...extra,
    });
    if (response.ok) {
      const cookies = response.headers.getSetCookie().map((value) => value.split(';')[0]!);
      cookie = cookies.join('; ');
      csrf = cookies.find((value) => value.startsWith('mib_csrf='))!.slice('mib_csrf='.length);
    }
    return response;
  };

  it('answers a malformed percent escape with 400 and keeps running', async () => {
    expect((await fetch(`${base}/%`)).status).toBe(400);
    expect((await fetch(`${base}/api/v1/health`)).status).toBe(200);
    expect(server.child.exitCode).toBeNull();
  });

  it('bootstraps an administrator once, signs in, and creates a tenant', async () => {
    const { token } = JSON.parse(await readFile(path.join(dataDir, 'bootstrap.token'), 'utf8')) as {
      token: string;
    };
    const body = { token, username: 'admin', displayName: 'Admin', password: PASSWORD };
    expect((await post('/setup/bootstrap', body)).status).toBe(201);
    expect((await post('/setup/bootstrap', body)).status).toBe(410);
    // Not the web page: a probe must not read 200 as an open setup.
    expect((await fetch(`${base}/setup/bootstrap`)).status).toBe(410);
    expect((await signIn()).status).toBe(200);
    const created = await post('/api/v1/tenants', { slug: 'lab', name: 'Lab' }, signedIn());
    expect(created.status).toBe(201);
    tenantId = ((await created.json()) as { tenant: { id: string } }).tenant.id;
  }, 60_000);

  const open = (headers: Record<string, string>, token = csrf, tenant = tenantId) =>
    new WebSocket(
      `ws://127.0.0.1:${port}/api/v1/tenants/${tenant}/engine/socket`,
      ['mibbeacon.v1', `mibbeacon.csrf.${token}`],
      { headers },
    );
  const refusal = (socket: WebSocket) =>
    new Promise<number>((resolve) => {
      socket.on('unexpected-response', (_request, response) => resolve(response.statusCode!));
      socket.on('open', () => resolve(101));
      socket.on('error', () => undefined);
    });

  it('refuses the engine socket without session, origin, or CSRF proof', async () => {
    expect(await refusal(open({ origin: base }))).toBe(401);
    expect(await refusal(open({ cookie, origin: 'http://evil.example' }))).toBe(403);
    expect(await refusal(open({ cookie, origin: base }, 'wrong'))).toBe(403);
    expect(
      await refusal(open({ cookie, origin: base }, csrf, '00000000-0000-4000-8000-000000000000')),
    ).toBe(404);
  });

  it('runs engine operations for the tenant and closes on sign-out', async () => {
    const socket = open({ cookie, origin: base });
    const results = new Map<number, { ok: boolean; value?: unknown; error?: { code: string } }>();
    let ready = false;
    let closeCode = 0;
    socket.on('close', (code) => (closeCode = code));
    socket.on('message', (raw) => {
      const message = JSON.parse(raw.toString());
      if (message.type === 'ready') ready = true;
      if (message.type === 'result') results.set(message.id, message.result);
    });
    let nextId = 0;
    const call = async (method: string, ...args: unknown[]) => {
      const id = ++nextId;
      socket.send(JSON.stringify({ type: 'call', id, method, args }));
      await until(() => results.has(id));
      return results.get(id)!;
    };
    await until(() => ready);
    expect(await call('system.info')).toMatchObject({ ok: true });
    const created = await call('agents.create', {
      profile: { name: 'Core switch', host: '192.0.2.10', version: 'v2c' },
      secrets: { community: 'public' },
    });
    expect(created).toMatchObject({ ok: true });
    expect(JSON.stringify((await call('agents.list')).value)).toContain('Core switch');
    // Unclassified and dangerous methods never reach the worker.
    expect((await call('system.shutdown')).error?.code).toBe('PERMISSION');
    expect((await call('logs.export', '/tmp/x')).error?.code).toBe('PERMISSION');

    expect((await post('/api/v1/auth/logout', {}, signedIn())).status).toBe(204);
    await until(() => closeCode !== 0, 10_000);
    expect(closeCode).toBe(4401);
  }, 90_000);

  it('enrols TOTP and then requires the second factor', async () => {
    expect((await signIn()).status).toBe(200);
    const begin = await post('/api/v1/me/totp', { currentPassword: PASSWORD }, signedIn());
    const { secret } = (await begin.json()) as { secret: string };
    const confirmed = await post('/api/v1/me/totp/confirm', { code: totpCode(secret) }, signedIn());
    expect(confirmed.status).toBe(200);
    const challenged = await signIn();
    expect(challenged.status).toBe(401);
    expect(await challenged.json()).toMatchObject({ error: { code: 'factor_required' } });
    // The confirmation consumed the current step; the next one is inside the window.
    expect((await signIn({ totpCode: totpCode(secret, Date.now(), 1) })).status).toBe(200);
  }, 60_000);

  it('refuses a foreign origin on the legacy development bridge', async () => {
    const other = await freePort();
    const data = await mkdtemp(path.join(tmpdir(), 'mib-legacy-'));
    const bridge = startServer({
      MIB_BEACON_SERVER_DATA: data,
      MIB_BEACON_SERVER_PORT: String(other),
      MIB_BEACON_ENABLE_LEGACY_ENGINE_BRIDGE: 'true',
    });
    const connect = (origin: string) =>
      new Promise<boolean>((resolve) => {
        const socket = new WebSocket(`ws://127.0.0.1:${other}/ws`, { headers: { origin } });
        socket.on('open', () => {
          socket.close();
          resolve(true);
        });
        socket.on('error', () => resolve(false));
      });
    try {
      await until(() => bridge.output().includes('server listening'));
      expect(await connect('http://evil.example')).toBe(false);
      expect(await connect(`http://127.0.0.1:${other}`)).toBe(true);
    } finally {
      const exited = new Promise((resolve) => bridge.child.once('exit', resolve));
      bridge.child.kill('SIGTERM');
      await exited;
      await rm(data, { recursive: true, force: true });
    }
  }, 90_000);

  it('refuses to expose development mode beyond loopback', async () => {
    const exposed = startServer({
      MIB_BEACON_SERVER_DATA: dataDir,
      MIB_BEACON_SERVER_HOST: '0.0.0.0',
    });
    const code = await new Promise((resolve) => exposed.child.once('exit', resolve));
    expect(code).toBe(1);
    expect(exposed.output()).toContain('only listens on loopback');
  }, 60_000);
});
