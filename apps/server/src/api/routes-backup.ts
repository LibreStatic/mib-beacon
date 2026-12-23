/**
 * Backup of the appliance, for appliance administrators. Archives are encrypted to the
 * caller's public recipient and stay on the server: copying them off, restoring, and
 * upgrading are offline commands (docs/APPLIANCE-OPERATIONS.md).
 */
import { PERMISSIONS } from '@mibbeacon/control-plane';

import { MaintenanceError } from '../operations/errors';
import { MAINTENANCE_STATUS } from '../operations/routes';
import type { MaintenanceService } from '../operations/service';
import { ApiError, type ApiRoute } from './router';
import { count, flag, list, object, text } from './schema';

export interface BackupRouteDependencies {
  readonly maintenance?: MaintenanceService;
}

const archive = object({ name: text(), kind: text(), createdAt: text(), bytes: count() });

export function backupRoutes(deps: BackupRouteDependencies): ApiRoute[] {
  const run = async <T>(operation: (service: MaintenanceService) => Promise<T>): Promise<T> => {
    if (!deps.maintenance)
      throw new ApiError(503, 'unavailable', 'Backups are not available on this server.');
    try {
      return await operation(deps.maintenance);
    } catch (error) {
      if (!(error instanceof MaintenanceError)) throw error;
      throw new ApiError(
        MAINTENANCE_STATUS[error.code] ?? 500,
        // Distinct from a revision conflict, which clients resolve by reloading.
        error.code === 'CONFLICT' ? 'backup_conflict' : error.code.toLowerCase(),
        error.message,
      );
    }
  };
  const shared = { tag: 'backups', access: PERMISSIONS.manageApplianceSettings } as const;

  return [
    {
      ...shared,
      method: 'GET',
      path: '/api/v1/admin/backups',
      operationId: 'listBackups',
      summary: 'Archives on the server, newest first, and whether a backup is running.',
      response: object({
        backups: list(archive, 10_000),
        running: flag,
        keep: count(),
        directory: text(4_096),
      }),
      handler: () =>
        run(async (service) => ({
          body: {
            backups: await service.listBackups(),
            running: service.busy,
            keep: service.keep,
            directory: service.directory,
          },
        })),
    },
    {
      ...shared,
      method: 'POST',
      path: '/api/v1/admin/backups',
      operationId: 'createBackup',
      summary: 'Back up the appliance, or one tenant, to age recipients.',
      body: object({
        'recipient?': text(256),
        'recipients?': list(text(256), 16),
        'tenantId?': text(64),
        'keep?': count(0, 10_000),
      }),
      response: object({
        backup: object({
          path: text(),
          mode: text(),
          createdAt: count(),
          bytes: count(),
          sha256: text(),
          tenants: count(),
          skippedFiles: count(),
          pruned: list(text(), 10_000),
        }),
      }),
      status: 201,
      idempotency: 'optional',
      handler: (context) =>
        run(async (service) => {
          const body = context.body as {
            recipient?: string;
            recipients?: string[];
            tenantId?: string;
            keep?: number;
          };
          const result = await service.createBackup({
            recipients: body.recipients ?? (body.recipient ? [body.recipient] : []),
            tenantId: body.tenantId,
            keep: body.keep,
            actorIdentityId: context.actor!.identity!.id,
          });
          const name = result.path.slice(result.path.lastIndexOf('/') + 1);
          return {
            body: { backup: { ...result, path: name } },
            target: { type: 'backup', id: name },
          };
        }),
    },
    {
      ...shared,
      method: 'POST',
      path: '/api/v1/admin/backups/{name}/verify',
      operationId: 'verifyBackup',
      summary: 'Compare an archive with the checksum written when it was created.',
      body: object({}),
      response: object({ name: text(), sha256: text(), intact: flag }),
      handler: (context) =>
        run(async (service) => ({
          body: await service.verifyBackup(context.params.name!),
          target: { type: 'backup', id: context.params.name! },
        })),
    },
  ];
}
