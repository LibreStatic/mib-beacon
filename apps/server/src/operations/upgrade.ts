/**
 * Controlled upgrade, run by the new release while the server is stopped:
 * verified backup of the untouched data, rehearsal of the migration on copies, then the
 * same steps for real with an atomic switch. The previous database and volumes stay
 * untouched, so rolling back is one switch followed by starting the previous image.
 */
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';

import { ControlPlaneStore } from '@mibbeacon/control-plane';
import { identityToRecipient } from 'age-encryption';

import { snapshotDatabase } from '../workers/worker-checkpoint';
import { createBackup } from './backup';
import { MaintenanceError } from './errors';
import {
  controlDatabasePath,
  inspectInstallation,
  maintenanceDirectory,
  writeStamp,
  type InstallationState,
} from './installation';
import { restoreBackup, type RestoreOptions, type RestorePhase } from './restore';
import { recoverSwitch } from './switch';
import type { TenantDataHost } from './tenant-host';

export interface UpgradeOptions {
  readonly dataDir: string;
  readonly masterKey: Buffer;
  /** Proves the pre-upgrade backup can be restored; never stored by the appliance. */
  readonly identity: string;
  readonly extraRecipients?: readonly string[];
  readonly backupDirectory: string;
  readonly hostFor: (store: ControlPlaneStore, masterKey: Buffer) => TenantDataHost;
  readonly onPhase?: (
    stage: 'backup' | 'rehearsal' | 'apply',
    phase?: RestorePhase,
  ) => void | Promise<void>;
}

export interface UpgradeResult {
  readonly upgraded: boolean;
  readonly state: InstallationState;
  readonly backup?: string;
  readonly switchId?: string;
  readonly tenants?: number;
}

export async function upgradeInstallation(options: UpgradeOptions): Promise<UpgradeResult> {
  const { dataDir } = options;
  await recoverSwitch(dataDir);
  const state = inspectInstallation(dataDir);
  if (state === 'newer')
    throw new MaintenanceError(
      'UNSUPPORTED',
      'This data directory was written by a newer release; it cannot be downgraded in place.',
    );
  if (state !== 'upgrade-required') {
    if (state === 'current') await writeStamp(dataDir);
    return { upgraded: false, state };
  }
  const recipients = [
    await identityToRecipient(options.identity),
    ...(options.extraRecipients ?? []),
  ];

  await options.onPhase?.('backup');
  await mkdir(maintenanceDirectory(dataDir), { recursive: true, mode: 0o700 });
  const scratch = await mkdtemp(path.join(maintenanceDirectory(dataDir), 'upgrade-'));
  let backup: string;
  try {
    // Workers need a readable control database; a copy keeps the live one unmigrated.
    const copy = path.join(scratch, 'control.db');
    snapshotDatabase(controlDatabasePath(dataDir), copy);
    const store = new ControlPlaneStore(copy);
    const host = options.hostFor(store, options.masterKey);
    try {
      backup = (
        await createBackup({
          dataDir,
          masterKey: options.masterKey,
          host,
          recipients,
          outputDirectory: options.backupDirectory,
        })
      ).path;
    } finally {
      await host.close();
      store.close();
    }
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }

  const restore = (rehearse: boolean): RestoreOptions => ({
    dataDir,
    archivePath: backup,
    identity: options.identity,
    configuredMasterKey: options.masterKey,
    hostFor: options.hostFor,
    rehearse,
    keepSessions: true,
    continuesLiveData: true,
    reason: 'upgrade',
    onPhase: (phase) => options.onPhase?.(rehearse ? 'rehearsal' : 'apply', phase),
  });
  await options.onPhase?.('rehearsal');
  await restoreBackup(restore(true));
  await options.onPhase?.('apply');
  const applied = await restoreBackup(restore(false));
  return {
    upgraded: true,
    state,
    backup,
    switchId: applied.switchId!,
    tenants: applied.tenants.length,
  };
}
