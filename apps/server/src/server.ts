/**
 * MIB Beacon — LAN server. Runs the engine on this host and serves the
 * react-native-web UI. The legacy raw EngineAPI WebSocket is an explicit
 * localhost-development escape hatch and is disabled by default.
 *
 * SNMP is sent FROM this host, so it must sit on the management network.
 */
import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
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
import { BootstrapService, BOOTSTRAP_ROUTE, createBootstrapRequestHandler } from './bootstrap';
import { createControlPlaneHttpHandler } from './control-plane-http';
import { assertLegacyEngineBridgeAllowed, legacyEngineBridgeEnabled } from './legacy-bridge';
import {
  createDockerTenantWorkerIntegration,
  createDockerTenantWorkerSpec,
} from './workers/docker-tenant-integration';
import {
  createServerSecretStore,
  resolveServerSecretKey,
  verifyServerSecretStore,
} from './secrets';
import { assertTransportSecurity } from './transport-security';

const PORT = Number(process.env.MIB_BEACON_SERVER_PORT ?? 8899);
const HOST = process.env.MIB_BEACON_SERVER_HOST ?? '0.0.0.0';
const WEB_DIR = path.resolve(import.meta.dirname, '../dist/web');
const DATA_DIR =
  process.env.MIB_BEACON_SERVER_DATA ?? path.join(os.homedir(), '.mibbeacon', 'server');

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};

async function main() {
  const production = process.env.MIB_BEACON_SERVER_DEV_LOCALHOST !== 'true';
  const legacyBridgeEnabled = legacyEngineBridgeEnabled();
  assertLegacyEngineBridgeAllowed(production, legacyBridgeEnabled);
  assertTransportSecurity({
    production,
    // This entrypoint currently uses node:http, so it cannot claim direct TLS.
    // A future https.createServer path may set this after binding certificates.
    directTls: false,
    trustedTlsProxy: process.env.MIB_BEACON_SERVER_TRUSTED_TLS_PROXY === 'true',
  });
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
  const tenantWorkers =
    workerRuntime === 'docker'
      ? createDockerTenantWorkerIntegration({
          controlPlane,
          tenantKeyMasterKey: controlPlaneKey,
          workerImage: requiredEnvironment('MIB_BEACON_WORKER_IMAGE'),
          network: process.env.MIB_BEACON_WORKER_NETWORK ?? 'mibbeacon-workers',
          ipcRoot: requiredEnvironment('MIB_BEACON_WORKER_IPC_ROOT'),
          daemonTrust: configuredDockerTrust(),
          allowRootful: process.env.MIB_BEACON_DOCKER_ALLOW_ROOTFUL === 'true',
          dockerBinary: process.env.MIB_BEACON_DOCKER_BINARY,
        })
      : undefined;
  const engine = legacyBridgeEnabled
    ? createEngine(
        createNodeTransport({ host: 'desktop-daemon', dataDir: DATA_DIR, secrets }),
        {
          dbPath: path.join(DATA_DIR, 'mibbeacon.db'),
          automation: { enabled: true },
        },
      )
    : undefined;
  const tenantEngine = tenantWorkers
    ? {
        start: (tenantId: string) =>
          tenantWorkers.start(createDockerTenantWorkerSpec(tenantId, requiredEnvironment('MIB_BEACON_WORKER_IMAGE')), {
            applianceAdmin: true,
          }),
        call: (authContext: { applianceAdmin?: boolean; tenantIds?: readonly string[] }, tenantId: string, method: 'health.get' | 'mibs.list') =>
          tenantWorkers.client.call(authContext, tenantId, method),
      }
    : undefined;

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
    allowedOrigins: configuredOrigins(PORT),
    secureCookies: process.env.MIB_BEACON_SERVER_DEV_LOCALHOST !== 'true',
    metricsEnabled: process.env.MIB_BEACON_SERVER_METRICS === 'true',
    tenantEngine,
  });
  const server = http.createServer((req, res) => {
    void handleControlPlaneHttp(req, res)
      .then((handled) => {
        if (handled) return;
        void handleBootstrap(req, res).then((bootstrapHandled) => {
          if (!bootstrapHandled) void serveStatic(req, res);
        });
      })
      .catch(() => {
        if (!res.headersSent) res.writeHead(500).end(JSON.stringify({ error: 'request failed' }));
      });
  });

  // --- WebSocket engine bridge ---
  // A validated 50 MiB text batch grows when JSON encoded over the bridge.
  const legacyEngine = engine;
  const wss = legacyEngine
    ? new WebSocketServer({ server, path: '/ws', maxPayload: 64 * 1024 * 1024 })
    : undefined;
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
    await tenantWorkers?.shutdown();
    await engine?.system.shutdown();
    controlPlane.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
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

function configuredDockerTrust(): 'rootful' | 'rootless' {
  const value = requiredEnvironment('MIB_BEACON_DOCKER_DAEMON_TRUST');
  if (value !== 'rootful' && value !== 'rootless')
    throw new Error('MIB_BEACON_DOCKER_DAEMON_TRUST must be rootful or rootless.');
  return value;
}

async function serveStatic(req: http.IncomingMessage, res: http.ServerResponse) {
  let urlPath = decodeURIComponent((req.url ?? '/').split('?')[0]!);
  if (urlPath === '/') urlPath = '/index.html';
  const filePath = path.join(WEB_DIR, urlPath);
  if (!filePath.startsWith(WEB_DIR)) {
    res.writeHead(403).end('forbidden');
    return;
  }
  try {
    const data = await readFile(filePath);
    res.writeHead(200, {
      'content-type': CONTENT_TYPES[path.extname(filePath)] ?? 'application/octet-stream',
    });
    res.end(data);
  } catch {
    // SPA fallback
    try {
      const html = await readFile(path.join(WEB_DIR, 'index.html'));
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(html);
    } catch {
      res
        .writeHead(404)
        .end('Web bundle not built. Run: pnpm --filter @mibbeacon/server build:web');
    }
  }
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
