import type { ControlPlaneStore, ControlWorkerLifecycleState } from '@mibbeacon/control-plane';

export const HEALTH_API_VERSION = 'v1' as const;

export interface ApplianceReadiness {
  readonly apiVersion: typeof HEALTH_API_VERSION;
  readonly status: 'ready' | 'degraded';
  readonly checks: {
    readonly controlPlane: 'ok' | 'failed';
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

/** Builds an admin-only snapshot without tenant identifiers or names. */
export function buildApplianceReadiness(store: ControlPlaneStore): ApplianceReadiness {
  const byState = Object.fromEntries(WORKER_STATES.map((state) => [state, 0])) as Record<
    ControlWorkerLifecycleState,
    number
  >;
  let controlPlane: ApplianceReadiness['checks']['controlPlane'] = 'ok';
  let workers: ReturnType<ControlPlaneStore['listWorkerLifecycleStates']> = [];
  try {
    if (store.schemaVersion <= 0) controlPlane = 'failed';
    workers = store.listWorkerLifecycleStates();
  } catch {
    controlPlane = 'failed';
  }
  for (const worker of workers) byState[worker.state] += 1;
  return {
    apiVersion: HEALTH_API_VERSION,
    status: controlPlane === 'ok' ? 'ready' : 'degraded',
    checks: { controlPlane, workers: { total: workers.length, byState } },
  };
}

/** Renders bounded aggregate metrics only; tenant labels and names are excluded. */
export function renderApplianceMetrics(readiness: ApplianceReadiness): string {
  const lines = [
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
