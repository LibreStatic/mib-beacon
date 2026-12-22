/**
 * MIB Beacon — LAN server. Serves the react-native-web UI and the control plane; each
 * tenant's engine runs in its own worker, reached over an authenticated WebSocket. The
 * legacy raw EngineAPI WebSocket is an explicit localhost-development escape hatch and is
 * disabled by default.
 *
 * SNMP is sent FROM this host, so it must sit on the management network.
 */
import http from 'node:http';
import { mkdir, statfs } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { WebSocketServer, type WebSocket } from 'ws';
import { createNodeTransport } from '@mibbeacon/transport/node';
import { createEngine } from '@mibbeacon/core';
import {
  AuthService,
  AuthorizationService,
  ControlPlaneStore,
  ServiceAccountService,
  SessionService,
} from '@mibbeacon/control-plane';
import { dispatchEngineCall, ENGINE_EVENT_CHANNELS } from '@mibbeacon/core/bridge';
import {
  BootstrapService,
  BOOTSTRAP_ROUTE,
  createBootstrapRequestHandler,
  describeBootstrapStart,
} from './bootstrap';
import { createControlPlaneHttpHandler } from './control-plane-http';
import { assertLegacyEngineBridgeAllowed, legacyEngineBridgeEnabled } from './legacy-bridge';
import {
  createDockerTenantWorkerIntegration,
  createDockerTenantWorkerSpec,
} from './workers/docker-tenant-integration';
import { resolveDaemonTrust } from './workers/daemon-probe';
import { createDockerCommandRunner } from './workers/docker-runtime';
import { createLocalTenantWorkerIntegration } from './workers/local-tenant-integration';
import { createEngineSocketServer } from './events/socket';
import { serveStatic } from './static';
import {
  createServerSecretStore,
  resolveServerSecretKey,
  verifyServerSecretStore,
} from './secrets';
import { assertTransportSecurity } from './transport-security';

const PORT = Number(process.env.MIB_BEACON_SERVER_PORT ?? 8899);
const DEV_LOCALHOST = process.env.MIB_BEACON_SERVER_DEV_LOCALHOST === 'true';
const HOST = process.env.MIB_BEACON_SERVER_HOST ?? (DEV_LOCALHOST ? '127.0.0.1' : '0.0.0.0');
const LOOPBACK_HOSTS = new Set(['127.0.0.1', '::1', 'localhost']);
// Only used to derive the in-process worker spec, which never pulls an image.
const LOCAL_WORKER_IMAGE = `local/worker@sha256:${'0'.repeat(64)}`;
const WEB_DIR = path.resolve(import.meta.dirname, '../dist/web');
const DATA_DIR =
  process.env.MIB_BEACON_SERVER_DATA ?? path.join(os.homedir(), '.mibbeacon', 'server');

async function main() {
  const production = !DEV_LOCALHOST;
  // Development mode has no TLS and may expose the unauthenticated bridge.
  if (!production && !LOOPBACK_HOSTS.has(HOST))
    throw new Error(
      'MIB_BEACON_SERVER_DEV_LOCALHOST=true only listens on loopback; unset MIB_BEACON_SERVER_HOST or use 127.0.0.1 or ::1.',
    );
  const trustedTlsProxy = process.env.MIB_BEACON_SERVER_TRUSTED_TLS_PROXY === 'true';
  const legacyBridgeEnabled = legacyEngineBridgeEnabled();
  assertLegacyEngineBridgeAllowed(production, legacyBridgeEnabled);
  assertTransportSecurity({
    production,
    // This entrypoint currently uses node:http, so it cannot claim direct TLS.
    // A future https.createServer path may set this after binding certificates.
    directTls: false,
    trustedTlsProxy,
  });
  if (production && !process.env.MIB_BEACON_ALLOWED_ORIGINS?.trim())
    throw new Error(
      'Set MIB_BEACON_ALLOWED_ORIGINS to the https:// origin that browsers use to reach this server.',
    );
  await mkdir(DATA_DIR, { recursive: true });
  const secretStoreOptions = {
    filePath: path.join(DATA_DIR, 'credentials.json'),
    key: await resolveServerSecretKey({
      dataDir: DATA_DIR,
      key: process.env.MIB_BEACON_SERVER_SECRET_KEY,
      keyFile: process.env.MIB_BEACON_SERVER_SECRET_KEY_FILE,
      allowGeneratedKey: process.env.MIB_BEACON_SERVER_GENERATE_SECRET_KEY === 'true',
    }),
  };
  await verifyServerSecretStore(secretStoreOptions);
  const secrets = createServerSecretStore(secretStoreOptions);
  const controlPlane = new ControlPlaneStore(path.join(DATA_DIR, 'control.db'));
  const bootstrap = new BootstrapService(controlPlane, {
    tokenFilePath: path.join(DATA_DIR, 'bootstrap.token'),
  });
  const bootstrapStart = await bootstrap.start(process.env.MIB_BEACON_BOOTSTRAP === '1');
  let bootstrapEnabled = bootstrapStart.enabled;
  if (!bootstrapStart.enabled && bootstrapStart.reason !== 'explicit_mode_required')
    console.log(describeBootstrapStart(bootstrapStart));
  else if (!bootstrapStart.enabled && controlPlane.count('identities') === 0)
    console.log(describeBootstrapStart(bootstrapStart));
  const controlPlaneKey = Buffer.from(secretStoreOptions.key, 'base64');
  const auth = new AuthService(controlPlane, { encryptionKey: controlPlaneKey });
  const sessions = new SessionService(controlPlane);
  const authorization = new AuthorizationService(controlPlane);
  const serviceAccounts = new ServiceAccountService(controlPlane, authorization);
  const workerRuntime = process.env.MIB_BEACON_TENANT_WORKER_RUNTIME ?? 'in-process';
  if (workerRuntime !== 'docker' && workerRuntime !== 'in-process')
    throw new Error('MIB_BEACON_TENANT_WORKER_RUNTIME must be docker or in-process.');
  if (production && workerRuntime !== 'docker')
    throw new Error('Production requires MIB_BEACON_TENANT_WORKER_RUNTIME=docker.');
  const workerImage =
    workerRuntime === 'docker'
      ? requiredEnvironment('MIB_BEACON_WORKER_IMAGE')
      : LOCAL_WORKER_IMAGE;
  const tenantWorkers =
    workerRuntime === 'docker'
      ? await createDockerWorkers(controlPlane, controlPlaneKey, workerImage)
      : createLocalTenantWorkerIntegration({
          controlPlane,
          tenantKeyMasterKey: controlPlaneKey,
          dataDir: DATA_DIR,
        });
  const engine = legacyBridgeEnabled
    ? createEngine(createNodeTransport({ host: 'desktop-daemon', dataDir: DATA_DIR, secrets }), {
        dbPath: path.join(DATA_DIR, 'mibbeacon.db'),
        automation: { enabled: true },
      })
    : undefined;
  const tenantEngine = {
    // Lazy start carries no privilege: it must never skip crash backoff.
    start: (tenantId: string) =>
      tenantWorkers.start(createDockerTenantWorkerSpec(tenantId, workerImage)),
    call: (
      authContext: { applianceAdmin?: boolean; tenantIds?: readonly string[] },
      tenantId: string,
      method: 'health.get' | 'mibs.list',
    ) => tenantWorkers.client.call(authContext, tenantId, method),
  };
  const allowedOrigins = configuredOrigins(PORT);
  const engineSocket = createEngineSocketServer({
    store: controlPlane,
    sessions,
    authorization,
    csrfKey: controlPlaneKey,
    allowedOrigins,
    workers: tenantWorkers,
    startWorker: tenantEngine.start,
  });

  const handleBootstrap = createBootstrapRequestHandler(
    bootstrap,
    () => bootstrapEnabled,
    () => {
      bootstrapEnabled = false;
    },
  );
  const handleControlPlaneHttp = createControlPlaneHttpHandler({
    store: controlPlane,
    auth,
    authorization,
    tenantKeyMasterKey: controlPlaneKey,
    sessions,
    serviceAccounts,
    csrfKey: controlPlaneKey,
    allowedOrigins,
    secureCookies: production,
    trustProxyHeaders: trustedTlsProxy,
    bootstrapRequired: () => bootstrapEnabled,
    readinessInputs: () => ({
      freeDiskBytes,
      workers: tenantWorkers.supervisor.listWorkers(),
    }),
    metricsEnabled: process.env.MIB_BEACON_SERVER_METRICS === 'true',
    tenantEngine,
  });
  // Sampled off the request path so readiness stays synchronous.
  let freeDiskBytes: number | null = null;
  const sampleDisk = () =>
    statfs(DATA_DIR).then(
      (stats) => {
        freeDiskBytes = stats.bavail * stats.bsize;
      },
      () => {
        freeDiskBytes = null;
      },
    );
  await sampleDisk();
  setInterval(() => void sampleDisk(), 30_000).unref();

  const handleRequest = async (req: http.IncomingMessage, res: http.ServerResponse) => {
    if (await handleControlPlaneHttp(req, res)) return;
    if (await handleBootstrap(req, res)) return;
    await serveStatic(WEB_DIR, req, res);
  };
  const server = http.createServer((req, res) => {
    void handleRequest(req, res).catch(() => {
      if (!res.headersSent) res.writeHead(500).end(JSON.stringify({ error: 'request failed' }));
      else res.destroy();
    });
  });

  // --- WebSocket engine bridge ---
  // A validated 50 MiB text batch grows when JSON encoded over the bridge.
  const legacyEngine = engine;
  const wss = legacyEngine
    ? new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 * 1024 })
    : undefined;
  server.on('upgrade', (request, socket, head) => {
    if (engineSocket.handleUpgrade(request, socket, head)) return;
    const origin = request.headers.origin;
    // Browsers always send Origin; refusing foreign ones blocks cross-site WebSockets.
    if (wss && request.url === '/ws' && (!origin || allowedOrigins.includes(origin))) {
      wss.handleUpgrade(request, socket, head, (ws) => wss.emit('connection', ws, request));
      return;
    }
    socket.destroy();
  });
  const clients = new Set<WebSocket>();

  wss?.on('connection', (ws) => {
    clients.add(ws);
    ws.on('message', async (raw) => {
      let msg: { type?: string; id?: number; method?: string; args?: unknown[] };
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }
      if (msg.type === 'call' && msg.method) {
        const result = await dispatchEngineCall(legacyEngine!, msg.method, msg.args ?? []);
        if (ws.readyState === ws.OPEN)
          ws.send(JSON.stringify({ type: 'result', id: msg.id, result }));
      }
    });
    ws.on('close', () => clients.delete(ws));
    ws.on('error', () => clients.delete(ws));
  });

  // Broadcast engine events to every connected client.
  if (engine) {
    for (const channel of ENGINE_EVENT_CHANNELS) {
      engine.events.subscribe(channel, (event) => {
        const payload = JSON.stringify({ type: 'event', event });
        for (const ws of clients) if (ws.readyState === ws.OPEN) ws.send(payload);
      });
    }
  }

  let shuttingDown = false;
  const shutdown = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    for (const ws of clients) ws.close();
    engineSocket.close();
    await tenantWorkers.shutdown();
    await engine?.system.shutdown();
    controlPlane.close();
    const closed = new Promise<void>((resolve) => server.close(() => resolve()));
    server.closeAllConnections();
    await closed;
  };
  process.once('SIGINT', () => void shutdown().finally(() => process.exit(0)));
  process.once('SIGTERM', () => void shutdown().finally(() => process.exit(0)));

  server.listen(PORT, HOST, () => {
    if (engine) void engine.system.info(); // legacy development engine ready
    console.log(`\nMIB Beacon server listening on ${HOST}:${PORT}`);
    if (bootstrapEnabled) {
      console.log(
        `Bootstrap mode enabled; read the one-time token from ${bootstrapStart.tokenFilePath}`,
      );
      console.log(
        `POST bootstrap credentials to ${BOOTSTRAP_ROUTE} before ${new Date(bootstrapStart.expiresAt!).toISOString()}.`,
      );
    }
    console.log('Open in a browser on this network:');
    console.log(`  http://localhost:${PORT}`);
    for (const url of lanUrls(PORT)) console.log(`  ${url}`);
    if (legacyBridgeEnabled)
      console.log(
        '\nWARNING: legacy unauthenticated engine bridge enabled for explicit local development only.\n',
      );
    else
      console.log(
        '\nAuthenticated appliance API is the only supported control path. SNMP is sent from this host.\n',
      );
  });
}

function requiredEnvironment(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required for the configured worker runtime.`);
  return value;
}

/** The daemon reports its own mode; MIB_BEACON_DOCKER_DAEMON_TRUST only asserts it. */
async function createDockerWorkers(
  controlPlane: ControlPlaneStore,
  tenantKeyMasterKey: Buffer,
  workerImage: string,
) {
  const dockerBinary = process.env.MIB_BEACON_DOCKER_BINARY;
  const expected = process.env.MIB_BEACON_DOCKER_DAEMON_TRUST?.trim() || undefined;
  if (expected !== undefined && expected !== 'rootful' && expected !== 'rootless')
    throw new Error('MIB_BEACON_DOCKER_DAEMON_TRUST must be rootful or rootless.');
  const allowRootful = process.env.MIB_BEACON_DOCKER_ALLOW_ROOTFUL === 'true';
  const { trust, warnings } = await resolveDaemonTrust(
    createDockerCommandRunner({ daemonTrust: 'rootless', dockerBinary }),
    allowRootful,
  );
  if (expected !== undefined && expected !== trust)
    throw new Error(
      `MIB_BEACON_DOCKER_DAEMON_TRUST is ${expected}, but the daemon reports it is ${trust}.`,
    );
  for (const warning of warnings) console.warn(warning);
  const workers = createDockerTenantWorkerIntegration({
    controlPlane,
    tenantKeyMasterKey,
    workerImage,
    network: process.env.MIB_BEACON_WORKER_NETWORK ?? 'mibbeacon-workers',
    ipcRoot: requiredEnvironment('MIB_BEACON_WORKER_IPC_ROOT'),
    daemonTrust: trust,
    ...(trust === 'rootful' ? { allowRootful } : {}),
    dockerBinary,
    ipcGroupId: configuredIpcGroup(),
    trapPorts: parseTrapPorts(process.env.MIB_BEACON_WORKER_TRAP_PORTS),
  });
  await workers.reconcile();
  return workers;
}

function configuredIpcGroup(): number | undefined {
  const value = process.env.MIB_BEACON_WORKER_IPC_GID?.trim();
  if (!value) return undefined;
  if (!/^[1-9][0-9]*$/.test(value))
    throw new Error('MIB_BEACON_WORKER_IPC_GID must be a group ID.');
  return Number(value);
}

/** `<tenant-id>=<udp-port>` pairs, comma separated. */
function parseTrapPorts(value: string | undefined): Map<string, number> {
  const ports = new Map<string, number>();
  for (const entry of value?.split(',').filter((item) => item.trim()) ?? []) {
    const match = entry.trim().match(/^([0-9a-f-]{36})=([0-9]{1,5})$/i);
    const port = Number(match?.[2]);
    if (!match || port < 1 || port > 65_535 || [...ports.values()].includes(port))
      throw new Error('MIB_BEACON_WORKER_TRAP_PORTS must be unique <tenant-id>=<port> pairs.');
    ports.set(match[1]!.toLowerCase(), port);
  }
  return ports;
}

function lanUrls(port: number): string[] {
  const out: string[] = [];
  for (const addrs of Object.values(os.networkInterfaces())) {
    for (const a of addrs ?? []) {
      if (a.family === 'IPv4' && !a.internal) out.push(`http://${a.address}:${port}`);
    }
  }
  return out;
}

function configuredOrigins(port: number): string[] {
  const configured =
    process.env.MIB_BEACON_ALLOWED_ORIGINS?.split(',')
      .map((value) => value.trim())
      .filter(Boolean) ?? [];
  return [
    ...new Set([
      `http://localhost:${port}`,
      `http://127.0.0.1:${port}`,
      ...lanUrls(port),
      ...configured,
    ]),
  ];
}

main().catch((e) => {
  console.error('server failed to start:', e);
  process.exit(1);
});
