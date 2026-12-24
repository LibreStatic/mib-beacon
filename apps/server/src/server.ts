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
import { DEFAULT_BACKUP_KEEP } from './operations/backup';
import {
  acquireInstallationLock,
  assertMasterKeyOpensTenants,
  assertStartableInstallation,
  MaintenanceGate,
  volumeRevision,
  writeStamp,
} from './operations/installation';
import { startAdminSocket } from './operations/routes';
import { createApplianceRuntime, positiveSetting } from './operations/runtime';
import { parseResumeSetting, resumeTenants } from './workers/resume-tenants';
import { DEFAULT_MAX_ACTIVE_WORKERS } from './workers/supervisor';
import { recoverSwitch } from './operations/switch';
import { createMaintenanceService } from './operations/service';
import { createEngineSocketServer } from './events/socket';
import { createPublicEventServer } from './events/public-events';
import { TenantEventHub } from './events/tenant-events';
import { parseMessage } from './events/message';
import { attachUpgradeHandlers } from './events/upgrade';
import { createTenantEngineGateway } from './api/engine-gateway';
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
  if (production && process.env.MIB_BEACON_SERVER_GENERATE_SECRET_KEY === 'true')
    throw new Error(
      'Production refuses a generated master key. Mount one with MIB_BEACON_SERVER_SECRET_KEY_FILE.',
    );
  await mkdir(DATA_DIR, { recursive: true });
  // Excludes a second server and every offline maintenance command.
  const releaseInstallation = await acquireInstallationLock(DATA_DIR);
  // A restore, upgrade or key rotation that was interrupted is finished before any read.
  await recoverSwitch(DATA_DIR);
  assertStartableInstallation(
    DATA_DIR,
    !production || process.env.MIB_BEACON_SERVER_ALLOW_UNVERIFIED_MIGRATION === 'true',
  );
  const secretStoreOptions = {
    filePath: path.join(DATA_DIR, 'credentials.json'),
    key: await resolveServerSecretKey({
      dataDir: DATA_DIR,
      key: process.env.MIB_BEACON_SERVER_SECRET_KEY,
      keyFile: process.env.MIB_BEACON_SERVER_SECRET_KEY_FILE,
      allowGeneratedKey: process.env.MIB_BEACON_SERVER_GENERATE_SECRET_KEY === 'true',
    }),
  };
  if (production && new Set(Buffer.from(secretStoreOptions.key, 'base64')).size < 8)
    throw new Error(
      'Production refuses a placeholder master key; generate one with openssl rand -base64 32.',
    );
  await verifyServerSecretStore(secretStoreOptions);
  const secrets = createServerSecretStore(secretStoreOptions);
  if (production && process.env.MIB_BEACON_TENANT_WORKER_RUNTIME !== 'docker')
    throw new Error('Production requires MIB_BEACON_TENANT_WORKER_RUNTIME=docker.');
  // Before the store: it records the volumes of an older database while it still looks older.
  const runtime = await createApplianceRuntime(process.env, DATA_DIR);
  const controlPlane = new ControlPlaneStore(path.join(DATA_DIR, 'control.db'));
  await writeStamp(DATA_DIR);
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
  // A replaced key file is not remounted into an existing container; fail here, not per tenant.
  assertMasterKeyOpensTenants(controlPlane, controlPlaneKey);
  const auth = new AuthService(controlPlane, { encryptionKey: controlPlaneKey });
  const sessions = new SessionService(controlPlane);
  const authorization = new AuthorizationService(controlPlane);
  const serviceAccounts = new ServiceAccountService(controlPlane, authorization);
  const tenantWorkers = await runtime.createWorkers(controlPlane, controlPlaneKey);
  const engine = legacyBridgeEnabled
    ? createEngine(createNodeTransport({ host: 'desktop-daemon', dataDir: DATA_DIR, secrets }), {
        dbPath: path.join(DATA_DIR, 'mibbeacon.db'),
        automation: { enabled: true },
      })
    : undefined;
  const tenantEngine = {
    // Lazy start carries no privilege: it must never skip crash backoff.
    start: (tenantId: string) =>
      tenantWorkers.start(runtime.specFor(tenantId, volumeRevision(DATA_DIR, tenantId))),
    call: (
      authContext: { applianceAdmin?: boolean; tenantIds?: readonly string[] },
      tenantId: string,
      method: 'health.get' | 'mibs.list',
    ) => tenantWorkers.client.call(authContext, tenantId, method),
  };
  const allowedOrigins = configuredOrigins(PORT);
  const engineSocket = createEngineSocketServer({
    clientAddress: (request) => handleControlPlaneHttp.clientAddress(request),
    store: controlPlane,
    sessions,
    authorization,
    csrfKey: controlPlaneKey,
    allowedOrigins,
    workers: tenantWorkers,
    startWorker: tenantEngine.start,
  });

  const engineGateway = createTenantEngineGateway(tenantWorkers, tenantEngine.start);
  const eventHub = new TenantEventHub(engineGateway);

  const handleBootstrap = createBootstrapRequestHandler(
    bootstrap,
    () => bootstrapEnabled,
    () => {
      bootstrapEnabled = false;
    },
  );
  const gate = new MaintenanceGate();
  const maintenance = createMaintenanceService({
    dataDir: DATA_DIR,
    backupDirectory: process.env.MIB_BEACON_BACKUP_DIR?.trim() || path.join(DATA_DIR, 'backups'),
    masterKey: controlPlaneKey,
    store: controlPlane,
    host: runtime.maintenanceHost(tenantWorkers),
    gate,
    keep: positiveSetting(process.env, 'MIB_BEACON_BACKUP_KEEP') ?? DEFAULT_BACKUP_KEEP,
  });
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
    engineGateway,
    eventHub,
    stopTenantWorker: (tenantId) => tenantWorkers.stop(tenantId, 'tenant disabled'),
    maintenance,
  });
  const publicEvents = createPublicEventServer({
    hub: eventHub,
    authorize: handleControlPlaneHttp.authorizeEvents,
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

  const closeAdminSocket = await startAdminSocket(DATA_DIR, maintenance).catch((error: unknown) => {
    console.warn(
      `Maintenance socket unavailable: ${error instanceof Error ? error.message : 'unknown error'}`,
    );
    return async () => undefined;
  });
  void resumeTenants({
    setting: parseResumeSetting(process.env.MIB_BEACON_PREWARM_TENANTS),
    tenantIds: controlPlane
      .listTenants()
      .filter((tenant) => tenant.enabled)
      .map((tenant) => tenant.id),
    maxActiveWorkers:
      positiveSetting(process.env, 'MIB_BEACON_MAX_ACTIVE_WORKERS') ?? DEFAULT_MAX_ACTIVE_WORKERS,
    start: tenantEngine.start,
    open: (tenantId) => tenantEngine.call({ applianceAdmin: true }, tenantId, 'health.get'),
    warn: (message) => console.warn(message),
  });

  const handleRequest = async (req: http.IncomingMessage, res: http.ServerResponse) => {
    if (gate.blocks(req.method, req.url)) {
      res.writeHead(503, { 'retry-after': '10', 'content-type': 'application/json' });
      res.end(
        JSON.stringify({
          error: { code: 'maintenance', message: 'A backup is running; retry shortly.' },
        }),
      );
      return;
    }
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
  attachUpgradeHandlers(server, [
    engineSocket.handleUpgrade,
    publicEvents.handleUpgrade,
    (request, socket, head) => {
      const origin = request.headers.origin;
      // Browsers always send Origin; refusing foreign ones blocks cross-site WebSockets.
      if (!wss || request.url !== '/ws' || (origin && !allowedOrigins.includes(origin)))
        return false;
      wss.handleUpgrade(request, socket, head, (ws) => wss.emit('connection', ws, request));
      return true;
    },
  ]);
  const clients = new Set<WebSocket>();

  wss?.on('connection', (ws) => {
    clients.add(ws);
    ws.on('message', async (raw) => {
      const msg = parseMessage(raw.toString()) as {
        type?: string;
        id?: number;
        method?: string;
        args?: unknown[];
      } | null;
      if (msg?.type === 'call' && typeof msg.method === 'string') {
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
    publicEvents.close();
    eventHub.close();
    await closeAdminSocket();
    await tenantWorkers.shutdown();
    await engine?.system.shutdown();
    controlPlane.close();
    releaseInstallation();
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
