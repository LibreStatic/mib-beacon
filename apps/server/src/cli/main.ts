/**
 * Maintenance command line of the appliance. `backup` talks to a running server; every
 * other command that changes data needs the server to be stopped. Keys are read from
 * files and never printed.
 */
import http from 'node:http';
import { lstat, readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';

import { ControlPlaneStore } from '@mibbeacon/control-plane';
import { generateX25519Identity, identityToRecipient } from 'age-encryption';

import { reencryptServerSecrets, resolveServerSecretKey } from '../secrets';
import { snapshotDatabase } from '../workers/worker-checkpoint';
import {
  createBackup,
  DEFAULT_BACKUP_KEEP,
  listBackupFiles,
  pruneBackups,
} from '../operations/backup';
import { MaintenanceError } from '../operations/errors';
import {
  acquireInstallationLock,
  assertMasterKeyOpensTenants,
  assertStartableInstallation,
  controlDatabasePath,
  credentialsPath,
  maintenanceDirectory,
  readStamp,
} from '../operations/installation';
import { restoreBackup, verifyBackup, type RestoreOptions } from '../operations/restore';
import { adminSocketPath } from '../operations/routes';
import { createApplianceRuntime, positiveSetting } from '../operations/runtime';
import {
  activate,
  cleanupRollbackTargets,
  readHistory,
  rekeyControlDatabase,
  recoverSwitch,
  rollbackSwitch,
  holdThroughWorkers,
  type StaleVolume,
} from '../operations/switch';
import { upgradeInstallation } from '../operations/upgrade';

const USAGE = `Usage: node dist/cli.cjs <command> [options]
  keygen            --output <identity file>
  backup            --recipient <age1...> [--tenant <id>] [--keep <n>]
  list
  verify            --archive <file> --identity-file <file>
  rehearse          --archive <file> --identity-file <file> [key options]
  restore           --archive <file> --identity-file <file> [key options] [--slug <slug>]
  upgrade           --identity-file <file> [--recipient <age1...>]
  rollback          [--previous-master-key-file <file>] [--skip-tenant <id>]
  rotate-master-key --new-master-key-file <file>
  history
  cleanup           [--keep <n>]
Key options for a full restore: --new-master-key-file <file> | --install-master-key <new file>`;

async function main(): Promise<void> {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      recipient: { type: 'string', multiple: true },
      tenant: { type: 'string' },
      keep: { type: 'string' },
      output: { type: 'string' },
      archive: { type: 'string' },
      'identity-file': { type: 'string' },
      'new-master-key-file': { type: 'string' },
      'previous-master-key-file': { type: 'string' },
      'install-master-key': { type: 'string' },
      'skip-tenant': { type: 'string', multiple: true },
      slug: { type: 'string' },
      help: { type: 'boolean' },
    },
  });
  const command = positionals[0];
  if (!command || values.help) return console.log(USAGE);

  const env = process.env;
  const dataDir = env.MIB_BEACON_SERVER_DATA ?? path.join(os.homedir(), '.mibbeacon', 'server');
  const backupDirectory = env.MIB_BEACON_BACKUP_DIR?.trim() || path.join(dataDir, 'backups');
  const keep =
    values.keep === undefined
      ? positiveSetting(env, 'MIB_BEACON_BACKUP_KEEP')
      : nonNegative(values.keep);
  const need = (name: 'output' | 'archive' | 'identity-file' | 'new-master-key-file') => {
    const value = values[name];
    if (!value) throw new MaintenanceError('INVALID_INPUT', `--${name} is required.`);
    return value;
  };
  const archive = () => {
    const value = need('archive');
    return value.includes('/') ? path.resolve(value) : path.join(backupDirectory, value);
  };
  const identity = () => readIdentity(need('identity-file'));
  const configuredKey = async (): Promise<Buffer | null> => {
    const keyFile = env.MIB_BEACON_SERVER_SECRET_KEY_FILE;
    const inline = env.MIB_BEACON_SERVER_SECRET_KEY;
    if (!keyFile?.trim() && !inline?.trim() && env.MIB_BEACON_SERVER_GENERATE_SECRET_KEY !== 'true')
      return null;
    const key = await resolveServerSecretKey({
      dataDir,
      key: inline,
      keyFile,
      allowGeneratedKey: env.MIB_BEACON_SERVER_GENERATE_SECRET_KEY === 'true',
    });
    return Buffer.from(key, 'base64');
  };
  const requiredKey = async () => {
    const key = await configuredKey();
    if (!key)
      throw new MaintenanceError('INVALID_INPUT', 'MIB_BEACON_SERVER_SECRET_KEY_FILE is required.');
    return key;
  };
  const keyFromFile = async (file: string | undefined) =>
    file
      ? Buffer.from(
          await resolveServerSecretKey({
            dataDir,
            key: undefined,
            keyFile: path.resolve(file),
            allowGeneratedKey: false,
          }),
          'base64',
        )
      : null;
  const locked = async <T>(operation: () => Promise<T>): Promise<T> => {
    const release = await acquireInstallationLock(dataDir);
    try {
      // Finishes a switch that a crash or an I/O error interrupted, before anything reads.
      await recoverSwitch(dataDir);
      return await operation();
    } finally {
      release();
    }
  };
  /** Holds the queued work of the older volumes that a rollback is about to make live. */
  const holdQueuedRuns = async (database: string, volumes: readonly StaleVolume[]) => {
    const runtime = await createApplianceRuntime(env, dataDir);
    // A restore may have changed the key; the older data still needs the older one.
    const masterKey =
      (await keyFromFile(values['previous-master-key-file'])) ?? (await requiredKey());
    await holdThroughWorkers((path) => {
      const store = new ControlPlaneStore(path);
      try {
        assertMasterKeyOpensTenants(store, masterKey);
      } catch (error) {
        store.close();
        throw new MaintenanceError(
          'WRONG_KEY',
          `${(error as Error).message} To roll back past a key change, pass --previous-master-key-file.`,
        );
      }
      return { host: runtime.offlineHost(store, masterKey, path), close: () => store.close() };
    }, new Set(values['skip-tenant']))(database, volumes);
  };
  const restoreOptions = async (rehearse: boolean): Promise<RestoreOptions> => {
    const runtime = await createApplianceRuntime(env, dataDir);
    return {
      dataDir,
      archivePath: archive(),
      identity: await identity(),
      configuredMasterKey: await configuredKey(),
      newMasterKey: await keyFromFile(values['new-master-key-file']),
      installMasterKeyPath: values['install-master-key']
        ? path.resolve(values['install-master-key'])
        : null,
      hostFor: runtime.offlineHost,
      rehearse,
      slug: values.slug,
      onPhase: (phase) => console.error(`phase: ${phase}`),
    };
  };

  switch (command) {
    case 'keygen': {
      const secret = await generateX25519Identity();
      const recipient = await identityToRecipient(secret);
      await writeFile(need('output'), `# public key: ${recipient}\n${secret}\n`, {
        flag: 'wx',
        mode: 0o600,
      });
      console.log(`Recipient: ${recipient}`);
      console.log('Move the identity file off this host; without it no backup can be restored.');
      return;
    }
    case 'list':
      return print(await listBackupFiles(backupDirectory));
    case 'backup': {
      const request = {
        recipients: values.recipient ?? [],
        ...(values.tenant ? { tenantId: values.tenant } : {}),
        ...(values.keep === undefined ? {} : { keep }),
      };
      const served = await askServer(dataDir, request);
      if (served !== null) return print(served);
      // The server is stopped: take the backup offline.
      return locked(async () => {
        assertStartableInstallation(dataDir, false);
        const runtime = await createApplianceRuntime(env, dataDir);
        const masterKey = await requiredKey();
        const scratch = path.join(maintenanceDirectory(dataDir), 'offline-control.db');
        const { mkdir, rm } = await import('node:fs/promises');
        await mkdir(path.dirname(scratch), { recursive: true, mode: 0o700 });
        await rm(scratch, { force: true });
        snapshotDatabase(controlDatabasePath(dataDir), scratch);
        const store = new ControlPlaneStore(scratch);
        const host = runtime.offlineHost(store, masterKey, scratch);
        try {
          print(
            await createBackup({
              dataDir,
              masterKey,
              host,
              recipients: request.recipients,
              tenantId: values.tenant,
              outputDirectory: backupDirectory,
              keep: keep ?? DEFAULT_BACKUP_KEEP,
            }),
          );
        } finally {
          await host.close();
          store.close();
          await rm(scratch, { force: true });
        }
      });
    }
    case 'verify': {
      const { manifest, key } = await verifyBackup(archive(), await identity());
      key.fill(0);
      return print({
        valid: true,
        mode: manifest.mode,
        appVersion: manifest.appVersion,
        createdAt: new Date(manifest.createdAt).toISOString(),
        controlSchema: manifest.controlSchema,
        engineSchema: manifest.engineSchema,
        tenants: manifest.tenants.map(({ id, slug }) => ({ id, slug })),
        files: manifest.entries.length,
      });
    }
    case 'rehearse':
    case 'restore':
      return locked(async () =>
        print(await restoreBackup(await restoreOptions(command === 'rehearse'))),
      );
    case 'upgrade':
      return locked(async () => {
        const runtime = await createApplianceRuntime(env, dataDir);
        print(
          await upgradeInstallation({
            dataDir,
            masterKey: await requiredKey(),
            identity: await identity(),
            extraRecipients: values.recipient,
            backupDirectory,
            hostFor: runtime.offlineHost,
            onPhase: (stage, phase) => console.error(`${stage}${phase ? `: ${phase}` : ''}`),
          }),
        );
      });
    case 'rollback':
      return locked(async () => {
        const record = await rollbackSwitch(dataDir, { holdQueuedRuns });
        print({ rolledBack: true, switchId: record.id, previousRelease: readStamp(dataDir) });
      });
    case 'history':
      return print(await readHistory(dataDir));
    case 'cleanup':
      return locked(async () => {
        const runtime = await createApplianceRuntime(env, dataDir);
        const store = new ControlPlaneStore(':memory:');
        const host = runtime.offlineHost(store, Buffer.alloc(32));
        try {
          const result = await cleanupRollbackTargets(dataDir, host, keep ?? 1);
          if (keep) await pruneBackups(backupDirectory, 'full', keep);
          print(result);
        } finally {
          await host.close();
          store.close();
        }
      });
    case 'rotate-master-key':
      return locked(async () => {
        assertStartableInstallation(dataDir, false);
        const from = await requiredKey();
        const to = (await keyFromFile(need('new-master-key-file')))!;
        const { mkdir, rm } = await import('node:fs/promises');
        const scratch = maintenanceDirectory(dataDir);
        await mkdir(scratch, { recursive: true, mode: 0o700 });
        const control = path.join(scratch, 'rotate-control.db');
        const credentials = path.join(scratch, 'rotate-credentials.json');
        await rm(control, { force: true });
        await rm(credentials, { force: true });
        snapshotDatabase(controlDatabasePath(dataDir), control);
        rekeyControlDatabase(control, from, to);
        const current = await readFile(credentialsPath(dataDir), 'utf8').catch(() => null);
        if (current !== null)
          await writeFile(
            credentials,
            reencryptServerSecrets(current, from.toString('base64'), to.toString('base64')),
            { mode: 0o600 },
          );
        const record = await activate({
          dataDir,
          reason: 'master key rotation',
          control,
          credentials: current === null ? null : credentials,
          stamp: readStamp(dataDir),
        });
        print({ rotated: true, switchId: record.id });
        console.error('Configure the server with the new master key file before starting it.');
      });
    default:
      throw new MaintenanceError('INVALID_INPUT', `Unknown command.\n${USAGE}`);
  }
}

/** null when no server is listening, so the caller may work offline. */
function askServer(dataDir: string, body: unknown): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const request = http.request(
      {
        socketPath: adminSocketPath(dataDir),
        path: '/backups',
        method: 'POST',
        headers: { 'content-type': 'application/json' },
      },
      (response) => {
        const chunks: Buffer[] = [];
        response.on('data', (chunk: Buffer) => chunks.push(chunk));
        response.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          const parsed = JSON.parse(text) as { error?: { message: string }; backup?: unknown };
          if (response.statusCode === 201) resolve(parsed.backup);
          else reject(new MaintenanceError('FAILED', parsed.error?.message ?? 'Backup failed.'));
        });
        response.on('error', reject);
      },
    );
    request.on('error', (error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT' || error.code === 'ECONNREFUSED') resolve(null);
      else reject(error);
    });
    request.end(JSON.stringify(body));
  });
}

async function readIdentity(file: string): Promise<string> {
  const stats = await lstat(file).catch(() => null);
  if (!stats?.isFile() || (stats.mode & 0o077) !== 0)
    throw new MaintenanceError(
      'INVALID_INPUT',
      'The identity file must be a regular file readable only by its owner (mode 0600).',
    );
  const line = (await readFile(file, 'utf8'))
    .split('\n')
    .map((value) => value.trim())
    .find((value) => value.startsWith('AGE-SECRET-KEY-'));
  if (!line) throw new MaintenanceError('WRONG_KEY', 'The identity file holds no age identity.');
  return line;
}

function nonNegative(value: string): number {
  if (!/^[0-9]{1,6}$/.test(value))
    throw new MaintenanceError('INVALID_INPUT', '--keep must be a number.');
  return Number(value);
}

function print(value: unknown): void {
  console.log(JSON.stringify(value, null, 2));
}

main().then(
  () => process.exit(0),
  (error: unknown) => {
    const code = error instanceof MaintenanceError ? ` (${error.code})` : '';
    console.error(`error${code}: ${error instanceof Error ? error.message : 'unknown error'}`);
    process.exit(1);
  },
);
