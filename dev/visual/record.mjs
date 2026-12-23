// Re-records dev/visual/fixtures/engine.json from a real server and a throwaway SNMP agent.
// Run it only when the engine or appliance API used by the captured screens changes:
//   pnpm visual:record && pnpm visual:update
/* global URL, WebSocket, document, fetch, location, setTimeout */
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir, hostname, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { CASES, VIEWPORTS } from './scenarios.mjs';
import { buildBundle } from './run.mjs';
import {
  arrange,
  FIXTURES,
  isApiPath,
  ORIGIN,
  prepare,
  serveBundle,
  SOCKET_URL,
} from './harness.mjs';

const ROOT = resolve(import.meta.dirname, '../..');
const PASSWORD = 'visual-fixture-only-Passw0rd!';
const TRAP_PORT = 11631;
const snmp = createRequire(join(ROOT, 'packages/core/package.json'))('net-snmp');

const data = mkdtempSync(join(tmpdir(), 'mibbeacon-visual-'));
const container = `mibbeacon-visual-snmpd-${process.pid}`;
let server;
let browser;

const fixtures = { recordedAt: Date.now(), tenantId: null, http: {}, rpc: {} };

function startAgent() {
  execFileSync('docker', ['build', '-q', '-t', 'mibbeacon-visual-snmpd', join(ROOT, 'dev/snmpd')]);
  execFileSync('docker', [
    'run',
    '-d',
    '--rm',
    '--name',
    container,
    '-p',
    '127.0.0.1::161/udp',
    'mibbeacon-visual-snmpd',
  ]);
  const mapping = execFileSync('docker', ['port', container, '161/udp']).toString().trim();
  return Number(mapping.split('\n')[0].split(':').pop());
}

async function startServer() {
  server = spawn(process.execPath, ['--import', 'tsx', 'src/server.ts'], {
    cwd: join(ROOT, 'apps/server'),
    env: {
      PATH: process.env.PATH,
      HOME: data,
      XDG_CONFIG_HOME: data,
      MIB_BEACON_BOOTSTRAP: '1',
      MIB_BEACON_SERVER_DEV_LOCALHOST: 'true',
      MIB_BEACON_SERVER_DATA: join(data, 'data'),
      MIB_BEACON_SERVER_PORT: new URL(ORIGIN).port,
      MIB_BEACON_SERVER_GENERATE_SECRET_KEY: 'true',
    },
    stdio: 'ignore',
  });
  for (let attempt = 0; attempt < 120; attempt += 1) {
    if (server.exitCode !== null) throw new Error('The server exited during start-up.');
    try {
      await fetch(`${ORIGIN}/api/v1/setup`);
      break;
    } catch {
      await new Promise((done) => setTimeout(done, 500));
    }
  }
  const { token } = JSON.parse(readFileSync(join(data, 'data/bootstrap.token'), 'utf8'));
  const response = await fetch(`${ORIGIN}/setup/bootstrap`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: ORIGIN },
    body: JSON.stringify({
      token,
      username: 'admin',
      displayName: 'Fixture Admin',
      password: PASSWORD,
    }),
  });
  if (!response.ok) throw new Error(`Bootstrap failed with ${response.status}.`);
}

async function signIn(context) {
  const page = await context.newPage();
  await page.route((url) => !isApiPath(url.pathname), serveBundle);
  await page.goto(ORIGIN);
  await page.locator('input').first().fill('admin');
  await page.locator('input[type="password"]').fill(PASSWORD);
  await page.keyboard.press('Enter');
  await page.waitForResponse((response) => response.url().endsWith('/api/v1/auth/login'));
  fixtures.tenantId = await page.evaluate(async () => {
    const csrf = document.cookie.match(/mib_csrf=([^;]+)/)?.[1] ?? '';
    const response = await fetch('/api/v1/tenants', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-csrf-token': csrf },
      body: JSON.stringify({ name: 'Network lab', slug: 'network-lab' }),
    });
    const body = await response.json();
    return body.id ?? body.tenant?.id ?? null;
  });
  if (!fixtures.tenantId) throw new Error('Tenant creation failed.');
  return page;
}

async function seed(page, agentPort) {
  await page.evaluate(
    async ({ tenantId, agentPort, trapPort }) => {
      const csrf = document.cookie.match(/mib_csrf=([^;]+)/)?.[1] ?? '';
      const socket = new WebSocket(
        `ws://${location.host}/api/v1/tenants/${tenantId}/engine/socket`,
        ['mibbeacon.v1', `mibbeacon.csrf.${csrf}`],
      );
      const pending = new Map();
      await new Promise((ready, fail) => {
        socket.onerror = fail;
        socket.onmessage = (event) => {
          const message = JSON.parse(event.data);
          if (message.type === 'ready') ready();
          if (message.type === 'result') pending.get(message.id)?.(message.result);
        };
      });
      let id = 0;
      const call = async (method, ...args) => {
        id += 1;
        const result = await new Promise((done) => {
          pending.set(id, done);
          socket.send(JSON.stringify({ type: 'call', id, method, args }));
        });
        if (!result.ok) throw new Error(`${method}: ${result.error.message}`);
        return result.data ?? result.value;
      };
      const agent = (name, port) => ({
        profile: { name, host: '127.0.0.1', port, version: 'v2c' },
        secrets: { community: 'public' },
      });
      await call('agents.create', agent('Core switch', agentPort));
      await call(
        'agents.create',
        agent('Edge router with a deliberately long descriptive name', 161),
      );
      await call('traps.startReceiver', {
        port: trapPort,
        communities: ['public'],
        disableAuthorization: true,
      });
      socket.close();
    },
    { tenantId: fixtures.tenantId, agentPort, trapPort: TRAP_PORT },
  );
}

async function sendTraps() {
  const kinds = ['1.3.6.1.6.3.1.1.5.3', '1.3.6.1.6.3.1.1.5.4', '1.3.6.1.6.3.1.1.5.1'];
  for (let index = 0; index < 6; index += 1) {
    const session = snmp.createSession('127.0.0.1', 'public', {
      trapPort: TRAP_PORT,
      version: snmp.Version2c,
    });
    await new Promise((done, fail) =>
      session.trap(
        kinds[index % kinds.length],
        [
          {
            oid: `1.3.6.1.2.1.2.2.1.1.${index + 1}`,
            type: snmp.ObjectType.Integer,
            value: index + 1,
          },
          {
            oid: `1.3.6.1.2.1.2.2.1.2.${index + 1}`,
            type: snmp.ObjectType.OctetString,
            value: `GigabitEthernet0/${index}`,
          },
        ],
        (error) => (error ? fail(error) : done()),
      ),
    );
    session.close();
  }
}

/** Records every engine exchange of one page, keyed by method and arguments. */
async function recordSocket(page, pending) {
  await page.routeWebSocket(SOCKET_URL, (socket) => {
    const upstream = socket.connectToServer();
    const calls = new Map();
    const handles = new Map();
    let latest = null;
    socket.onMessage((raw) => {
      const message = JSON.parse(raw);
      const entry = { result: null, events: [] };
      fixtures.rpc[`${message.method} ${JSON.stringify(message.args)}`] = entry;
      calls.set(message.id, entry);
      pending.set(message.id, message.method);
      latest = entry;
      upstream.send(raw);
    });
    upstream.onMessage((raw) => {
      const message = JSON.parse(raw);
      if (message.type === 'result') {
        const entry = calls.get(message.id);
        entry.result = message.result;
        const handle = message.result.data?.handleId ?? message.result.value?.handleId;
        if (handle) handles.set(handle, entry);
        pending.delete(message.id);
      } else if (message.type === 'event') {
        const handle = message.event.payload?.handleId ?? message.event.handleId;
        (handles.get(handle) ?? latest)?.events.push(message.event);
      }
      socket.send(raw);
    });
  });
}

/** Removes anything that identifies the machine that recorded the fixtures. */
function sanitize(text) {
  const clean = text
    .replaceAll(data, '/var/lib/mibbeacon')
    .replaceAll(ROOT, '/opt/mibbeacon')
    .replaceAll(homedir(), '/home/operator')
    .replaceAll(hostname(), 'mibbeacon-host');
  // The address patterns skip dotted runs that continue on either side: those are OIDs.
  const leaked = clean.match(
    /\/home\/(?!operator)[\w-]+|(?<![\d.])(?:192\.168|10\.\d+|172\.(?:1[6-9]|2\d|3[01]))\.\d+\.\d+(?![\d.])/,
  );
  if (leaked) throw new Error(`The fixtures still contain host data: ${leaked[0]}`);
  return clean;
}

try {
  buildBundle();
  const agentPort = startAgent();
  fixtures.agentPort = agentPort;
  await startServer();
  browser = await chromium.launch({
    executablePath: process.env.MIB_BEACON_VISUAL_CHROME || '/usr/bin/google-chrome-stable',
  });
  const context = await browser.newContext();
  const admin = await signIn(context);
  await seed(admin, agentPort);
  await sendTraps();
  const state = await context.storageState();
  const problems = [];
  const only = process.env.MIB_BEACON_VISUAL_ONLY;
  for (const testCase of CASES.filter((item) => !only || new RegExp(only).test(item.name))) {
    const caseContext = await browser.newContext(testCase.signedOut ? {} : { storageState: state });
    const page = await caseContext.newPage();
    const pending = new Map();
    await page.route((url) => !isApiPath(url.pathname), serveBundle);
    await recordSocket(page, pending);
    page.on('response', async (response) => {
      const url = new URL(response.url());
      if (!isApiPath(url.pathname) || testCase.signedOut) return;
      const body = await response.text().catch(() => '');
      fixtures.http[`${response.request().method()} ${url.pathname}${url.search}`] = {
        status: response.status(),
        body,
      };
    });
    page.on('pageerror', (error) => problems.push(`${testCase.name}: ${error.message}`));
    await prepare(page, { ...testCase, size: VIEWPORTS[testCase.viewport] }, fixtures);
    const idle = async () => {
      let quiet = 0;
      for (let waited = 0; quiet < 6; waited += 1) {
        if (waited > 300) throw new Error(`engine calls never finished: ${[...pending.values()]}`);
        await new Promise((done) => setTimeout(done, 100));
        quiet = pending.size === 0 ? quiet + 1 : 0;
      }
    };
    try {
      await arrange(page, testCase, idle, agentPort);
      if (process.env.MIB_BEACON_VISUAL_PREVIEW)
        await page.screenshot({
          path: join(process.env.MIB_BEACON_VISUAL_PREVIEW, `${testCase.name}.png`),
        });
    } catch (error) {
      problems.push(`${testCase.name}: ${error.message.split('\n')[0]}`);
    }
    await caseContext.close();
  }
  if (problems.length) throw new Error(`Recording failed:\n${problems.join('\n')}`);
  if (only) process.exit(0);
  mkdirSync(dirname(FIXTURES), { recursive: true });
  writeFileSync(FIXTURES, sanitize(`${JSON.stringify(fixtures, null, 1)}\n`));
  console.log(`Recorded ${Object.keys(fixtures.rpc).length} engine calls.`);
} finally {
  await browser?.close();
  server?.kill('SIGKILL');
  try {
    execFileSync('docker', ['rm', '-f', container], { stdio: 'ignore' });
  } catch {
    // The container was never created.
  }
  rmSync(data, { recursive: true, force: true });
}
