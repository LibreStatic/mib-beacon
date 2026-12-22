import { createSocket } from 'node:dgram';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer as createNetServer, type AddressInfo, type Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer as createTlsServer } from 'node:tls';
import { createNodeTransport } from '@mibbeacon/transport/node';
import type { SecretStore, Transport } from '@mibbeacon/transport';
import { afterEach, describe, expect, it } from 'vitest';
import type { AutomationAction, EngineAPI, EngineEvent } from '../api/engine-api';
import { createEngine } from '../engine';

const fixtures = new URL('../../../transport/src/node/fixtures/', import.meta.url);
const COLD_START = '1.3.6.1.6.3.1.1.5.1';
const tick = () => new Promise((resolve) => setTimeout(resolve, 200));
const cleanups: Array<() => unknown> = [];

afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

function secrets(): SecretStore {
  const values = new Map<string, string>();
  return {
    set: async (key, value) => void values.set(key, value),
    get: async (key) => values.get(key) ?? null,
    delete: async (key) => void values.delete(key),
    isEncrypted: () => true,
  };
}

async function freeUdpPort(): Promise<number> {
  const socket = createSocket('udp4');
  await new Promise<void>((resolve) => socket.bind(0, '127.0.0.1', resolve));
  const { port } = socket.address();
  await new Promise<void>((resolve) => socket.close(() => resolve()));
  return port;
}

async function waitFor<T>(read: () => T | Promise<T>, done: (value: T) => boolean): Promise<T> {
  let value = await read();
  for (let attempt = 0; attempt < 250 && !done(value); attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 20));
    value = await read();
  }
  return value;
}

async function harness(
  options: {
    dbPath?: string;
    wrap?: (transport: Transport) => Transport;
  } = {},
) {
  const transport = createNodeTransport({ host: 'cli-local', secrets: secrets() });
  const engine = createEngine(options.wrap ? options.wrap(transport) : transport, {
    dbPath: options.dbPath ?? ':memory:',
    automation: { enabled: true, intervalMs: 50, retryDelaysMs: [1, 1, 1] },
  });
  const events: EngineEvent[] = [];
  engine.events.subscribe('automation', (event) => events.push(event));
  engine.events.subscribe('traps', (event) => events.push(event));
  cleanups.push(() => engine.traps.stopReceiver());
  return { engine, events };
}

async function receive(engine: EngineAPI, count = 1): Promise<void> {
  const port = await freeUdpPort();
  await engine.traps.startReceiver({ port, disableAuthorization: true, communities: ['public'] });
  for (let index = 0; index < count; index++) {
    await engine.traps.send({
      target: { host: '127.0.0.1', port, version: 'v2c', community: 'public' },
      kind: 'trap',
      trapOid: COLD_START,
      varbinds: [],
    });
  }
}

const notify: AutomationAction = {
  id: 'notify-1',
  kind: 'notify',
  enabled: true,
  titleTemplate: '{{trap.name}}',
  bodyTemplate: '{{trap.sourceAddress}}',
};

const rule = (actions: AutomationAction[]) => ({
  name: 'Cold start',
  enabled: true,
  priority: 1,
  condition: { trapOidGlob: COLD_START },
  actions: { actions },
});

describe('trap automation through the engine', () => {
  it('runs a notification and hands it to clients when the host has no sink', async () => {
    const { engine, events } = await harness();
    await engine.traps.rules.create(rule([notify]));
    await receive(engine);
    const runs = await waitFor(
      () => engine.automation.runs.list(),
      (list) => list[0]?.state === 'succeeded',
    );
    expect(runs[0]).toMatchObject({ actionKind: 'notify', state: 'succeeded' });
    expect(events).toContainEqual(
      expect.objectContaining({ channel: 'automation', kind: 'notification' }),
    );
  });

  it('keeps runs queued while the queue is paused', async () => {
    const { engine } = await harness();
    await engine.automation.settings.update({ queuePaused: true });
    const queued = await engine.automation.test(notify, 'trap');
    // Several scheduler intervals pass without the run being started.
    await tick();
    expect((await engine.automation.runs.get(queued.id))?.state).toBe('queued');
    await engine.automation.settings.update({ queuePaused: false });
    const done = await waitFor(
      () => engine.automation.runs.get(queued.id),
      (run) => run?.state === 'succeeded',
    );
    expect(done?.state).toBe('succeeded');
  });

  it('records a muted notification as failed', async () => {
    const { engine } = await harness();
    await engine.automation.settings.update({ trapNotifications: false });
    await engine.traps.rules.create(rule([notify]));
    await receive(engine);
    const runs = await waitFor(
      () => engine.automation.runs.list(),
      (list) => list[0]?.state === 'failed',
    );
    expect(runs[0]?.errorCode).toBe('NOTIFICATIONS_DISABLED');
  });

  it('limits the runs one rule can queue in a minute and keeps the excess visible', async () => {
    const { engine } = await harness();
    await engine.automation.settings.update({ rateLimitPerMinute: 2 });
    await engine.traps.rules.create(rule([notify]));
    await receive(engine, 4);
    const runs = await waitFor(
      () => engine.automation.runs.list(),
      (list) => list.length === 4 && list.every((run) => run.state !== 'queued'),
    );
    expect(runs.filter((run) => run.errorCode === 'RATE_LIMITED')).toHaveLength(2);
    expect(await engine.traps.list()).toHaveLength(4);
  });

  it('keeps capturing when a stored rule is corrupt and says which rule it is', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'mib-rules-'));
    cleanups.push(() => rm(directory, { recursive: true, force: true }));
    const dbPath = join(directory, 'engine.db');
    const { engine } = await harness({ dbPath });
    await engine.traps.rules.create(rule([notify]));
    const db = createNodeTransport({ host: 'cli-local' }).storage.open(dbPath);
    db.run("UPDATE trap_rules SET actions_json = '{'");
    db.close();
    await receive(engine);
    const records = await waitFor(
      () => engine.traps.list(),
      (list) => list.length === 1,
    );
    expect(records).toHaveLength(1);
    const [damaged] = await engine.traps.rules.list();
    expect(damaged).toMatchObject({ enabled: false, diagnostic: expect.any(String) });
  });

  it('stores the trap and its queued work together or not at all', async () => {
    let failCommit = true;
    const wrap = (transport: Transport): Transport => ({
      ...transport,
      storage: {
        open: (path) => {
          const db = transport.storage.open(path);
          let depth = 0;
          let queued = false;
          return {
            exec: (sql) => db.exec(sql),
            get: (sql, params) => db.get(sql, params),
            all: (sql, params) => db.all(sql, params),
            close: () => db.close(),
            run: (sql, params) => {
              if (sql.includes('INSERT INTO automation_runs')) queued = true;
              return db.run(sql, params);
            },
            transaction: <T>(work: () => T): T =>
              db.transaction(() => {
                depth += 1;
                try {
                  const result = work();
                  if (depth === 1 && queued && failCommit) {
                    failCommit = false;
                    queued = false;
                    throw new Error('simulated commit failure');
                  }
                  return result;
                } finally {
                  depth -= 1;
                }
              }),
          };
        },
      },
    });
    const { engine, events } = await harness({ wrap });
    await engine.traps.rules.create(rule([notify]));
    await receive(engine);
    await waitFor(
      () => failCommit,
      (pending) => !pending,
    );
    expect(await engine.traps.list()).toHaveLength(0);
    expect(await engine.automation.runs.list()).toHaveLength(0);
    expect(events.filter((event) => event.kind === 'queued')).toHaveLength(0);
  });
});

describe('automation configuration', () => {
  it('refuses an SMTP profile that could never send', async () => {
    const { engine } = await harness();
    await expect(
      engine.automation.profiles.save({
        kind: 'smtp',
        name: 'Host only',
        enabled: true,
        config: { host: 'smtp.example.test' },
      }),
    ).rejects.toThrow(/port, username/);
  });

  it('runs an allowed command template with its arguments kept separate', async () => {
    const { engine } = await harness();
    await engine.automation.settings.update({ commandActionsEnabled: true });
    const profile = await engine.automation.profiles.save({
      kind: 'command-template',
      name: 'Test file',
      enabled: true,
      // `test` exits 0 only when it receives the argument as one non-empty word.
      config: { executable: '/usr/bin/test', fixedArgs: ['-n'] },
    });
    const queued = await engine.automation.test(
      {
        id: 'command-1',
        kind: 'command',
        enabled: true,
        templateId: profile.id,
        arguments: { value: 'a b; exit 1' },
      },
      'trap',
    );
    const run = await waitFor(
      async () => (await engine.automation.runs.list()).find((item) => item.id === queued.id),
      (item) => item?.state !== 'queued' && item?.state !== 'running',
    );
    expect(run?.state).toBe('succeeded');
  });

  it('rejects actions that could never run instead of dropping them', async () => {
    const { engine } = await harness();
    await expect(
      engine.traps.rules.create(
        rule([
          {
            id: 'mail-1',
            kind: 'email',
            enabled: true,
            profileId: 'missing',
            to: ['ops@example.test'],
            subjectTemplate: 'x',
            bodyTemplate: 'y',
          },
        ]),
      ),
    ).rejects.toThrow();
    expect(await engine.traps.rules.list()).toHaveLength(0);
  });

  it('keeps command profiles off until the switch is turned on, at save and at run', async () => {
    const { engine } = await harness();
    const profile = {
      kind: 'command-template' as const,
      name: 'Echo',
      enabled: true,
      config: { executable: '/bin/echo', fixedArgs: ['fixed'] },
    };
    await expect(engine.automation.profiles.save(profile)).rejects.toThrow();
    await engine.automation.settings.update({ commandActionsEnabled: true });
    const saved = await engine.automation.profiles.save(profile);
    const action: AutomationAction = {
      id: 'command-1',
      kind: 'command',
      enabled: true,
      templateId: saved.id,
      arguments: { message: 'a; echo b' },
    };
    await engine.automation.settings.update({ commandActionsEnabled: false });
    await expect(engine.automation.test(action, 'trap')).rejects.toThrow();
    await engine.automation.settings.update({ commandActionsEnabled: true });
    const queued = await engine.automation.test(action, 'trap');
    await engine.automation.settings.update({ commandActionsEnabled: false });
    const after = await waitFor(
      async () => (await engine.automation.runs.list()).find((run) => run.id === queued.id),
      (run) => run?.state !== 'queued' && run?.state !== 'running',
    );
    expect(after?.state).toBe('failed');
  });
});

type MailScript = (command: 'MAIL' | 'DATA', attempt: number) => string | 'drop';

async function smtpServer(script: MailScript, tls: boolean) {
  const log: string[] = [];
  let attempts = 0;
  const sockets = new Set<Socket>();
  const session = (socket: Socket) => {
    sockets.add(socket);
    socket.on('error', () => undefined);
    let inData = false;
    let buffer = '';
    socket.write('220 localhost ESMTP\r\n');
    socket.on('data', (chunk) => {
      buffer += chunk.toString();
      let end: number;
      while ((end = buffer.indexOf('\r\n')) >= 0) {
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        if (inData) {
          if (line !== '.') continue;
          inData = false;
          const reply = script('DATA', attempts);
          if (reply === 'drop') socket.destroy();
          else socket.write(`${reply}\r\n`);
          continue;
        }
        const verb = line.split(' ')[0]!.toUpperCase();
        log.push(verb);
        if (verb === 'EHLO') socket.write('250-localhost\r\n250 AUTH PLAIN\r\n');
        else if (verb === 'AUTH') socket.write('235 ok\r\n');
        else if (verb === 'MAIL') {
          attempts += 1;
          socket.write(`${script('MAIL', attempts)}\r\n`);
        } else if (verb === 'DATA') {
          inData = true;
          socket.write('354 go\r\n');
        } else if (verb === 'QUIT') socket.end('221 bye\r\n');
        else if (verb === 'STARTTLS') socket.write('502 no\r\n');
        else socket.write('250 ok\r\n');
      }
    });
  };
  const server = tls
    ? createTlsServer(
        {
          key: await readFile(new URL('ftps-key.pem', fixtures)),
          cert: await readFile(new URL('ftps-cert.pem', fixtures)),
        },
        session,
      )
    : createNetServer(session);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  cleanups.push(() => {
    for (const socket of sockets) socket.destroy();
    server.close();
  });
  return { port: (server.address() as AddressInfo).port, log };
}

async function sendMail(script: MailScript, tls = true) {
  const server = await smtpServer(script, tls);
  const { engine } = await harness();
  const profile = await engine.automation.profiles.save({
    kind: 'smtp',
    name: 'Local fake',
    enabled: true,
    secret: 'fake-password',
    config: {
      host: 'localhost',
      port: server.port,
      secure: tls,
      username: 'beacon@example.test',
      ...(tls ? { ca: await readFile(new URL('ftps-cert.pem', fixtures), 'utf8') } : {}),
    },
  });
  await engine.automation.test(
    {
      id: 'mail-1',
      kind: 'email',
      enabled: true,
      profileId: profile.id,
      to: ['ops@example.test'],
      subjectTemplate: '{{trap.name}}',
      bodyTemplate: 'body',
    },
    'trap',
  );
  const runs = await waitFor(
    () => engine.automation.runs.list(),
    (list) => ['succeeded', 'failed', 'uncertain'].includes(list[0]?.state ?? ''),
  );
  return { run: runs[0]!, log: server.log };
}

describe('SMTP delivery against a local fake server', () => {
  it('retries transient rejections until the message is accepted', async () => {
    const { run } = await sendMail((command, attempt) =>
      command === 'MAIL' && attempt < 3 ? '451 try later' : '250 ok',
    );
    expect(run).toMatchObject({ state: 'succeeded', attempt: 3 });
  });

  it('gives up after three attempts', async () => {
    const { run } = await sendMail(() => '451 try later');
    expect(run).toMatchObject({ state: 'failed', attempt: 3 });
  });

  it('fails a permanent rejection at once', async () => {
    const { run } = await sendMail((command) => (command === 'MAIL' ? '550 no' : '250 ok'));
    expect(run).toMatchObject({ state: 'failed', attempt: 1 });
  });

  it('never retries when the connection drops after the message body', async () => {
    const { run } = await sendMail((command) => (command === 'DATA' ? 'drop' : '250 ok'));
    expect(run).toMatchObject({ state: 'uncertain', attempt: 1 });
  });

  it('refuses to authenticate when the server offers no STARTTLS', async () => {
    const { run, log } = await sendMail(() => '250 ok', false);
    expect(run.state).toBe('failed');
    expect(run.errorCode).toBe('SMTP_TLS');
    expect(log).not.toContain('AUTH');
  });
});
