/**
 * Maintenance operations offered by the running server. The HTTP routes, the local admin
 * socket, and an administration UI use this interface only.
 */
import { randomUUID } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';

import type { ControlPlaneStore } from '@mibbeacon/control-plane';

import { hashFile } from '../workers/worker-checkpoint';
import {
  ARCHIVE_NAME,
  createBackup,
  DEFAULT_BACKUP_KEEP,
  listBackupFiles,
  type BackupResult,
} from './backup';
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

export interface BackupFile {
  readonly name: string;
  readonly kind: string;
  readonly createdAt: string;
  readonly bytes: number;
}

export interface BackupVerification {
  readonly name: string;
  readonly sha256: string;
  /** False when the file no longer matches the checksum written when it was created. */
  readonly intact: boolean;
}

export interface MaintenanceService {
  createBackup(request: BackupRequest): Promise<BackupResult>;
  listBackups(): Promise<BackupFile[]>;
  /** Integrity only: decrypting needs the identity, which never reaches the server. */
  verifyBackup(name: string): Promise<BackupVerification>;
  /** Where archives are written inside the server. */
  readonly directory: string;
  /** Archives of each kind that are retained when a request does not say. */
  readonly keep: number;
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
    directory: options.backupDirectory,
    keep: options.keep ?? DEFAULT_BACKUP_KEEP,
    listBackups: async () =>
      Promise.all(
        (await listBackupFiles(options.backupDirectory)).map(async (file) => ({
          ...file,
          bytes: (await stat(path.join(options.backupDirectory, file.name))).size,
        })),
      ),
    verifyBackup: async (name) => {
      const file = path.join(options.backupDirectory, name);
      // Only names this server writes, so a request cannot reach any other file.
      if (!ARCHIVE_NAME.test(name) || !(await stat(file).catch(() => null))?.isFile())
        throw new MaintenanceError('NOT_FOUND', 'The backup does not exist.');
      const recorded = await readFile(`${file}.sha256`, 'utf8').catch(() => '');
      const { sha256 } = await hashFile(file);
      return { name, sha256, intact: recorded.split(/\s+/)[0] === sha256 };
    },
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
