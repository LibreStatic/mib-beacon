import {
  CONTROL_PLANE_SCHEMA_VERSION,
  type ControlPlaneStore,
  type ControlWorkerLifecycleState,
} from '@mibbeacon/control-plane';

export const HEALTH_API_VERSION = 'v1' as const;

export interface ApplianceReadiness {
  readonly apiVersion: typeof HEALTH_API_VERSION;
  readonly status: 'ready' | 'degraded' | 'failed';
  readonly checks: {
    readonly controlPlane: 'ok' | 'failed';
    readonly migrations: 'ok' | 'failed';
    readonly disk: 'ok' | 'low' | 'failed' | 'unknown';
    readonly supervisor: 'ok' | 'failed' | 'unknown';
    readonly queues: {
      readonly pending: number;
      readonly active: number;
      readonly saturated: boolean;
    };
    readonly workers: {
      readonly total: number;
      readonly byState: Readonly<Record<ControlWorkerLifecycleState, number>>;
    };
  };
}

const WORKER_STATES: readonly ControlWorkerLifecycleState[] = [
  'stopped',
  'starting',
  'ready',
  'draining',
  'failed',
  'backoff',
  'quarantined',
];

/** Free space below this makes the appliance degraded; below a tenth of it, failed. */
export const LOW_DISK_BYTES = 256 * 1024 * 1024;

/** Runtime facts the control database cannot know. Omitted ones are reported as unknown. */
export interface ReadinessInputs {
  readonly freeDiskBytes?: number | null;
  readonly workers?:
    | readonly {
        readonly pendingRequests: number;
        readonly concurrentRequests: number;
      }[]
    | null;
  readonly maxPendingRequests?: number;
}

/** Builds an admin-only snapshot without tenant identifiers or names. */
export function buildApplianceReadiness(
  store: ControlPlaneStore,
  inputs: ReadinessInputs = {},
): ApplianceReadiness {
  const byState = Object.fromEntries(WORKER_STATES.map((state) => [state, 0])) as Record<
    ControlWorkerLifecycleState,
    number
  >;
  let controlPlane: ApplianceReadiness['checks']['controlPlane'] = 'ok';
  let migrations: ApplianceReadiness['checks']['migrations'] = 'ok';
  let workers: ReturnType<ControlPlaneStore['listWorkerLifecycleStates']> = [];
  try {
    if (store.schemaVersion <= 0) controlPlane = 'failed';
    if (store.schemaVersion !== CONTROL_PLANE_SCHEMA_VERSION) migrations = 'failed';
    workers = store.listWorkerLifecycleStates();
  } catch {
    controlPlane = 'failed';
    migrations = 'failed';
  }
  for (const worker of workers) byState[worker.state] += 1;
  const disk: ApplianceReadiness['checks']['disk'] =
    inputs.freeDiskBytes === undefined
      ? 'unknown'
      : inputs.freeDiskBytes === null || inputs.freeDiskBytes < LOW_DISK_BYTES / 10
        ? 'failed'
        : inputs.freeDiskBytes < LOW_DISK_BYTES
          ? 'low'
          : 'ok';
  const supervisor: ApplianceReadiness['checks']['supervisor'] =
    inputs.workers === undefined ? 'unknown' : inputs.workers === null ? 'failed' : 'ok';
  const queues = {
    pending: (inputs.workers ?? []).reduce((sum, item) => sum + item.pendingRequests, 0),
    active: (inputs.workers ?? []).reduce((sum, item) => sum + item.concurrentRequests, 0),
    saturated: (inputs.workers ?? []).some(
      (item) => item.pendingRequests >= (inputs.maxPendingRequests ?? 100),
    ),
  };
  const failed = [controlPlane, migrations, disk, supervisor].includes('failed');
  const degraded =
    disk === 'low' ||
    queues.saturated ||
    byState.failed + byState.backoff + byState.quarantined > 0;
  return {
    apiVersion: HEALTH_API_VERSION,
    status: failed ? 'failed' : degraded ? 'degraded' : 'ready',
    checks: {
      controlPlane,
      migrations,
      disk,
      supervisor,
      queues,
      workers: { total: workers.length, byState },
    },
  };
}

/** Renders bounded aggregate metrics only; tenant labels and names are excluded. */
export function renderApplianceMetrics(readiness: ApplianceReadiness): string {
  const lines = [
    '# HELP mibbeacon_appliance_ready Whether every readiness check passes.',
    '# TYPE mibbeacon_appliance_ready gauge',
    `mibbeacon_appliance_ready ${readiness.status === 'ready' ? 1 : 0}`,
    '# HELP mibbeacon_control_plane_ready Whether the control plane is ready.',
    '# TYPE mibbeacon_control_plane_ready gauge',
    `mibbeacon_control_plane_ready ${readiness.checks.controlPlane === 'ok' ? 1 : 0}`,
    '# HELP mibbeacon_workers_total Number of persisted tenant worker records.',
    '# TYPE mibbeacon_workers_total gauge',
    `mibbeacon_workers_total ${readiness.checks.workers.total}`,
    '# HELP mibbeacon_workers Number of persisted workers by lifecycle state.',
    '# TYPE mibbeacon_workers gauge',
  ];
  for (const [state, count] of Object.entries(readiness.checks.workers.byState)) {
    lines.push(`mibbeacon_workers{state="${state}"} ${count}`);
  }
  return `${lines.join('\n')}\n`;
}
