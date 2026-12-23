import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

import { decryptTenantKeyEnvelope, type ControlPlaneStore } from '@mibbeacon/control-plane';

import { InProcessTenantWorkerTransport } from './in-process-transport';
import { createTenantWorkerIntegration, type TenantWorkerIntegration } from './integration';
import { createTenantEngine } from './worker-process';

/** Where the in-process runtime keeps the data a worker volume would hold. */
export function localTenantDirectory(dataDir: string, tenantId: string, revision: number): string {
  return path.join(dataDir, 'tenants', revision ? `${tenantId}.r${revision}` : tenantId);
}

/**
 * Localhost development only: one engine per tenant inside the server process. It keeps
 * data and keys per tenant but offers no process isolation, so production refuses it.
 */
export function createLocalTenantWorkerIntegration(options: {
  readonly controlPlane: ControlPlaneStore;
  readonly tenantKeyMasterKey: Uint8Array;
  readonly dataDir: string;
  /** Which tenant directories already hold data; such a directory is never created again. */
  readonly volumes?: {
    expected(tenantId: string, revision: number): boolean;
    record(tenantId: string, revision: number): void;
  };
}): TenantWorkerIntegration {
  return createTenantWorkerIntegration({
    initialGeneration: (tenantId) =>
      options.controlPlane.getWorkerLifecycleState(tenantId)?.generation ?? 0,
    lifecycleStateStore: options.controlPlane,
    healthCheckIntervalMs: 0,
    launcher: {
      launch: async (_spec, context) => ({
        id: `local-${context.tenantId}-${context.generation}`,
        tenantId: context.tenantId,
        generation: context.generation,
      }),
    },
    transportFactory: {
      create: async (spec, context) => {
        const envelope = options.controlPlane.getTenantKeyEnvelope(context.tenantId);
        if (!envelope) throw new Error('Tenant worker key provisioning is incomplete.');
        const revision = Number(spec.mounts[0]?.source?.match(/-r([0-9]+)$/)?.[1] ?? 0);
        const dataDir = localTenantDirectory(options.dataDir, context.tenantId, revision);
        if (!existsSync(dataDir) && options.volumes?.expected(context.tenantId, revision))
          throw new Error(
            `Tenant data directory ${dataDir} is missing. It holds the data of tenant ${context.tenantId}, so no empty one is created in its place. Put it back or restore the tenant from a backup.`,
          );
        await mkdir(dataDir, { recursive: true, mode: 0o700 });
        options.volumes?.record(context.tenantId, revision);
        const tenantKey = decryptTenantKeyEnvelope(
          context.tenantId,
          envelope.encryptedKey,
          options.tenantKeyMasterKey,
        );
        const transport = new InProcessTenantWorkerTransport({
          tenantId: context.tenantId,
          generation: context.generation,
          authenticateBootstrap: () => tenantKey,
          createEngine: ({ tenantKey: key }) => createTenantEngine(dataDir, key),
        });
        await transport.runtime.receive({
          protocolVersion: 1,
          type: 'bootstrap',
          tenantId: context.tenantId,
          generation: context.generation,
          challenge: 'local',
          keyEnvelope: 'local',
        });
        return Object.assign(transport, {
          close: async () => {
            await transport.runtime.receive({
              protocolVersion: 1,
              type: 'shutdown',
              tenantId: context.tenantId,
              generation: context.generation,
            });
          },
        });
      },
    },
  });
}
