/**
 * Maintenance operations offered by the running server. The HTTP routes, the local admin
 * socket, and an administration UI use this interface only.
 */
import { randomUUID } from 'node:crypto';

import type { ControlPlaneStore } from '@mibbeacon/control-plane';

import { createBackup, DEFAULT_BACKUP_KEEP, listBackupFiles, type BackupResult } from './backup';
import { MaintenanceError } from './errors';
import type { MaintenanceGate } from './installation';
import type { TenantDataHost } from './tenant-host';

export interface BackupRequest {
  readonly recipients: readonly string[];
  readonly tenantId?: string;
  readonly keep?: number;
  readonly signal?: AbortSignal;
  readonly actorIdentityId?: string | null;
}

export interface MaintenanceService {
  createBackup(request: BackupRequest): Promise<BackupResult>;
  listBackups(): ReturnType<typeof listBackupFiles>;
  readonly busy: boolean;
}

export function createMaintenanceService(options: {
  readonly dataDir: string;
  readonly backupDirectory: string;
  readonly masterKey: Buffer;
  readonly store: ControlPlaneStore;
  readonly host: TenantDataHost;
  readonly gate: MaintenanceGate;
  readonly keep?: number;
}): MaintenanceService {
  let busy = false;
  return {
    get busy() {
      return busy;
    },
    listBackups: () => listBackupFiles(options.backupDirectory),
    createBackup: async (request) => {
      if (busy) throw new MaintenanceError('CONFLICT', 'A backup is already running.');
      busy = true;
      const audit = (outcome: 'success' | 'failure') =>
        options.store.appendAudit({
          actorIdentityId: request.actorIdentityId ?? null,
          authKind: 'local',
          tenantId: request.tenantId ?? null,
          action: 'appliance.backup',
          targetType: request.tenantId ? 'tenant' : 'appliance',
          targetId: request.tenantId ?? 'appliance',
          outcome,
          ipAddress: null,
          requestId: randomUUID(),
          metadata: {},
        });
      try {
        const result = await createBackup({
          dataDir: options.dataDir,
          masterKey: options.masterKey,
          host: options.host,
          gate: options.gate,
          outputDirectory: options.backupDirectory,
          recipients: request.recipients,
          tenantId: request.tenantId,
          keep: request.keep ?? options.keep ?? DEFAULT_BACKUP_KEEP,
          signal: request.signal,
        });
        audit('success');
        return result;
      } catch (error) {
        // An unknown tenant cannot be referenced by the audit row.
        if (!request.tenantId || options.store.getTenant(request.tenantId)) audit('failure');
        throw error;
      } finally {
        busy = false;
      }
    },
  };
}
