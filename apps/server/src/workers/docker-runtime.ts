import { spawn, type ChildProcess, type SpawnOptions } from 'node:child_process';
import { chmod, chown, lstat, mkdir } from 'node:fs/promises';
import { basename, isAbsolute } from 'node:path';

import type { DockerLaunchPlan } from './docker-launcher';
import type { WorkerHandle } from './worker-launcher';
import { isTenantVolumeName, volumeApplianceId } from './tenant-volume';

/**
 * This is an operator-supplied trust declaration, not a daemon probe.
 * `rootful` explicitly accepts that the Docker daemon can act as host root;
 * `rootless` records the stronger deployment expectation. Neither mode gives
 * the worker the Docker socket, and this seam never mounts that socket.
 */
export type DockerDaemonTrust = 'rootful' | 'rootless';

export interface DockerWorkerContext {
  readonly tenantId: string;
  readonly generation: number;
}

export interface DockerCliRuntimeOptions {
  /** Must be explicit: there is no implicit rootful/rootless default. */
  readonly daemonTrust: DockerDaemonTrust;
  /** A command name or an absolute path whose basename is docker[.exe]. */
  readonly dockerBinary?: string;
  /** Injectable for tests; production uses the Node child-process spawn. */
  readonly spawnProcess?: typeof spawn;
  readonly runTimeoutMs?: number;
  readonly stopTimeoutMs?: number;
  readonly cleanupTimeoutMs?: number;
  /** Bounds the time allowed for a timed-out CLI process to die after SIGTERM. */
  readonly killGraceMs?: number;
  /** Prevents an unexpectedly chatty CLI from consuming unbounded memory. */
  readonly maxOutputBytes?: number;
  /** Which volumes already hold data; such a volume is never created again. */
  readonly tenantVolumes?: TenantVolumeRecords;
}

export interface TenantVolumeRecords {
  expected(tenantId: string, volumeName: string): boolean;
  record(tenantId: string, volumeName: string): void;
}

export interface DockerWorkerExecutorOptions extends DockerCliRuntimeOptions {
  /**
   * DockerLaunchPlan intentionally carries no authenticated worker context.
   * The adapter therefore requires the caller to supply that metadata rather
   * than inventing a generation or claiming that the worker handshake exists.
   */
  readonly resolveWorkerContext: (plan: DockerLaunchPlan) => DockerWorkerContext;
  /** Test/deployment seam; production defaults to Docker volume label enforcement. */
  readonly ensureTenantVolume?: (context: DockerWorkerContext, volumeName: string) => Promise<void>;
  /**
   * Group shared by the control plane and every worker. When set, the IPC directory is
   * group-writable (setgid) so a worker with another UID can create its socket there.
   */
  readonly ipcGroupId?: number;
  /** Runs before `docker run`: managed network creation and stale container removal. */
  readonly prepareLaunch?: (context: DockerWorkerContext, plan: DockerLaunchPlan) => Promise<void>;
  readonly afterStop?: (context: DockerWorkerContext) => Promise<void>;
  /** Follow the container with `docker wait` so its death is reported. */
  readonly watchExit?: boolean;
}

export interface DockerRunResult {
  readonly containerId: string;
}

export type DockerRuntimeErrorCode =
  | 'INVALID_OPTIONS'
  | 'INVALID_BINARY'
  | 'INVALID_PLAN'
  | 'WORKER_CONTEXT_REQUIRED'
  | 'DOCKER_SPAWN_FAILED'
  | 'DOCKER_RUN_FAILED'
  | 'DOCKER_RUN_TIMEOUT'
  | 'DOCKER_VOLUME_FAILED'
  | 'DOCKER_VOLUME_TIMEOUT'
  | 'DOCKER_OUTPUT_INVALID'
  | 'DOCKER_STOP_FAILED'
  | 'DOCKER_STOP_TIMEOUT'
  | 'DOCKER_CLEANUP_FAILED'
  | 'DOCKER_CLEANUP_TIMEOUT';

export class DockerRuntimeError extends Error {
  constructor(
    readonly code: DockerRuntimeErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'DockerRuntimeError';
  }
}

interface NormalizedRuntimeOptions {
  readonly daemonTrust: DockerDaemonTrust;
  readonly dockerBinary: string;
  readonly spawnProcess: typeof spawn;
  readonly runTimeoutMs: number;
  readonly stopTimeoutMs: number;
  readonly cleanupTimeoutMs: number;
  readonly killGraceMs: number;
  readonly maxOutputBytes: number;
  readonly tenantVolumes?: TenantVolumeRecords;
}

interface DockerCommandResult {
  readonly code: number | null;
  readonly signal: NodeJS.Signals | null;
  readonly stdout: string;
  readonly stderr: string;
  readonly timedOut: boolean;
}

type DockerCommandOutcome = Omit<DockerCommandResult, 'stdout' | 'stderr'>;

const DEFAULT_RUN_TIMEOUT_MS = 10_000;
const DEFAULT_STOP_TIMEOUT_MS = 5_000;
const DEFAULT_CLEANUP_TIMEOUT_MS = 5_000;
const DEFAULT_KILL_GRACE_MS = 250;
const DEFAULT_MAX_OUTPUT_BYTES = 64 * 1024;
const MAX_TIMEOUT_MS = 120_000;
const MAX_KILL_GRACE_MS = 5_000;
const MAX_OUTPUT_BYTES = 1024 * 1024;
const CONTAINER_ID = /^[a-f0-9]{12,64}$/i;
const TENANT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const IMAGE_WITH_DIGEST = /^[A-Za-z0-9][A-Za-z0-9./:_@-]*@sha256:[a-f0-9]{64}$/i;
const MANAGED_NAME =
  /^mibbeacon-worker-(?:[0-9a-f]{12}-)?[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TENANT_ID_LENGTH = 36;
const MANAGED_NETWORK = /^[a-z0-9][a-z0-9_.-]*$/i;
const MANAGED_VOLUME = /^[a-z0-9][a-z0-9_.-]*:\/tenant:rw$/i;
const MANAGED_IPC_MOUNT = /^type=bind,src=(\/[^,]+),dst=\/run\/mibbeacon$/;
const WORKER_TENANT_ID =
  /^MIB_BEACON_WORKER_TENANT_ID=([0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i;
const WORKER_GENERATION = /^MIB_BEACON_WORKER_GENERATION=([1-9][0-9]*)$/;
const UNSAFE_ARGUMENT =
  /(?:docker\.sock|(?:^|[\\/])var[\\/]run[\\/]docker|(?:^|[\\/])run[\\/]docker|--privileged(?:=|$)|--cap-add(?:=|$)|--pid(?:=|$)host|--ipc(?:=|$)host|--uts(?:=|$)host)/i;

/**
 * Execute one already-built launcher plan and parse Docker's detached ID.
 * This low-level function only owns CLI execution; it does not authenticate a
 * worker, perform IPC, or create production server wiring.
 */
export async function runDockerLaunchPlan(
  plan: DockerLaunchPlan,
  options: DockerCliRuntimeOptions,
): Promise<DockerRunResult> {
  const normalized = normalizeRuntimeOptions(options);
  validateDockerLaunchPlan(plan);
  if (plan.security.runtimeMode !== normalized.daemonTrust) {
    throw new DockerRuntimeError(
      'INVALID_PLAN',
      'Docker launch plan runtime mode does not match the daemon trust declaration.',
    );
  }
  const result = await runDockerCommand(normalized, [...plan.argv], normalized.runTimeoutMs);
  if (result.timedOut) {
    throw new DockerRuntimeError(
      'DOCKER_RUN_TIMEOUT',
      `Docker run exceeded the ${normalized.runTimeoutMs}ms deadline.`,
    );
  }
  if (result.code !== 0) {
    throw commandFailure('DOCKER_RUN_FAILED', 'Docker run failed', result);
  }
  const containerId = parseDetachedContainerId(result.stdout);
  return { containerId };
}

/**
 * Build the `execute(plan)` callback accepted by DockerWorkerLauncher.
 * The context resolver is deliberately mandatory because a Docker launch plan
 * has no generation field; callers must not fabricate authenticated metadata.
 */
export function createDockerCliExecutor(
  options: DockerWorkerExecutorOptions,
): (plan: DockerLaunchPlan) => Promise<WorkerHandle> {
  const normalized = normalizeRuntimeOptions(options);
  return async (plan) => {
    validateDockerLaunchPlan(plan);
    const context = options.resolveWorkerContext(plan);
    validateWorkerContext(context, plan);
    const volumeName = expectValueOption(plan.argv, '--volume').split(':', 1)[0]!;
    if (options.ensureTenantVolume) await options.ensureTenantVolume(context, volumeName);
    else await ensureDockerTenantVolume(context, volumeName, normalized);
    await ensurePrivateIpcDirectory(plan.security.ipcSource, options.ipcGroupId);
    await options.prepareLaunch?.(context, plan);
    const { containerId } = await runDockerLaunchPlan(plan, normalized);
    let stopPromise: Promise<void> | undefined;
    return {
      id: containerId,
      tenantId: context.tenantId,
      generation: context.generation,
      stop: async (_reason) => {
        stopPromise ??= stopDockerContainer(containerId, normalized).then(() =>
          options.afterStop?.(context),
        );
        return stopPromise;
      },
      ...(options.watchExit ? { exited: watchDockerExit(containerId, normalized) } : {}),
    };
  };
}

/** Validate the launcher-owned argv before it reaches child_process.spawn. */
export function validateDockerLaunchPlan(plan: DockerLaunchPlan): void {
  if (!isRecord(plan) || !Array.isArray(plan.argv) || plan.argv.length < 2) {
    throw new DockerRuntimeError(
      'INVALID_PLAN',
      'Docker launch plan must contain a non-empty argv.',
    );
  }
  if (
    !plan.argv.every(
      (argument) => typeof argument === 'string' && argument.length > 0 && !argument.includes('\0'),
    )
  ) {
    throw new DockerRuntimeError(
      'INVALID_PLAN',
      'Docker launch argv contains an empty or NUL-containing argument.',
    );
  }

  if (
    plan.security.runtime !== 'docker' ||
    (plan.security.runtimeMode !== 'rootful' && plan.security.runtimeMode !== 'rootless')
  ) {
    throw new DockerRuntimeError(
      'INVALID_PLAN',
      'Docker worker plan must declare its Docker daemon mode.',
    );
  }

  const argv = [...plan.argv];
  if (argv[0] !== 'run')
    throw new DockerRuntimeError('INVALID_PLAN', 'Docker executor accepts only docker run plans.');
  if (argv.some((argument) => UNSAFE_ARGUMENT.test(argument))) {
    throw new DockerRuntimeError(
      'INVALID_PLAN',
      'Docker launch argv contains a host, privilege, or Docker socket option.',
    );
  }
  if (!argv.includes('--rm') || !argv.includes('--detach') || !argv.includes('--read-only')) {
    throw new DockerRuntimeError(
      'INVALID_PLAN',
      'Docker worker plans must be detached, self-cleaning, and read-only.',
    );
  }
  if (!argv.includes('--cap-drop=ALL') || !argv.includes('--security-opt=no-new-privileges')) {
    throw new DockerRuntimeError(
      'INVALID_PLAN',
      'Docker worker plans must drop capabilities and disable privilege escalation.',
    );
  }

  expectOption(argv, '--user', '10001:10001');
  const network = expectValueOption(argv, '--network');
  if (
    !MANAGED_NETWORK.test(network) ||
    network.toLowerCase() === 'host' ||
    network.toLowerCase() === 'none'
  ) {
    throw new DockerRuntimeError(
      'INVALID_PLAN',
      'Docker worker network must be an opaque managed network.',
    );
  }
  const volume = expectValueOption(argv, '--volume');
  if (!MANAGED_VOLUME.test(volume)) {
    throw new DockerRuntimeError(
      'INVALID_PLAN',
      'Docker workers may mount only one managed tenant volume at /tenant.',
    );
  }
  if (
    argv.filter((argument) => argument === '--volume').length !== 1 ||
    argv.filter((argument) => argument === '--mount').length !== 1
  ) {
    throw new DockerRuntimeError(
      'INVALID_PLAN',
      'Docker workers require exactly one tenant volume and one private IPC mount.',
    );
  }
  const ipcMount = expectValueOption(argv, '--mount');
  const ipcMatch = ipcMount.match(MANAGED_IPC_MOUNT);
  if (
    !ipcMatch ||
    ipcMatch[1]!.split('/').includes('..') ||
    ipcMatch[1]!.endsWith('/') ||
    plan.security.ipcSource !== ipcMatch[1]
  ) {
    throw new DockerRuntimeError(
      'INVALID_PLAN',
      'Docker worker IPC mount must be a dedicated private directory matching its security declaration.',
    );
  }

  const pidsLimit = expectValueOption(argv, '--pids-limit');
  if (!/^[1-9][0-9]*$/.test(pidsLimit))
    throw new DockerRuntimeError('INVALID_PLAN', 'Docker PID limit must be positive.');
  const memoryLimit = expectValueOption(argv, '--memory');
  if (!/^[0-9]+(?:[bkmg]|bytes)?$/i.test(memoryLimit))
    throw new DockerRuntimeError('INVALID_PLAN', 'Docker memory limit is invalid.');
  const cpuLimit = expectValueOption(argv, '--cpus');
  if (!/^(?:0|[0-9]+(?:\.[0-9]+)?)$/.test(cpuLimit))
    throw new DockerRuntimeError('INVALID_PLAN', 'Docker CPU limit is invalid.');

  const name = expectValueOption(argv, '--name');
  if (!MANAGED_NAME.test(name))
    throw new DockerRuntimeError('INVALID_PLAN', 'Docker worker name must be tenant-scoped.');
  const workerEnvironments = repeatedOptionValues(argv, '--env');
  const workerTenantId = workerEnvironments
    .find((value) => WORKER_TENANT_ID.test(value))
    ?.match(WORKER_TENANT_ID)?.[1];
  if (
    workerEnvironments.length !== 3 ||
    !workerEnvironments.includes('MIB_BEACON_WORKER_RUN=true') ||
    !workerTenantId ||
    workerTenantId.toLowerCase() !== name.slice(-TENANT_ID_LENGTH).toLowerCase()
  ) {
    throw new DockerRuntimeError(
      'INVALID_PLAN',
      'Docker worker plans must contain exactly one explicit tenant runtime configuration.',
    );
  }
  const generationValue = workerEnvironments.find((value) => WORKER_GENERATION.test(value));
  if (!generationValue) {
    throw new DockerRuntimeError(
      'INVALID_PLAN',
      'Docker worker plans must declare a positive generation.',
    );
  }
  const image = argv.at(-1);
  if (!image || image.startsWith('-') || !IMAGE_WITH_DIGEST.test(image)) {
    throw new DockerRuntimeError(
      'INVALID_PLAN',
      'Docker worker image must be a pinned sha256 image.',
    );
  }
  if (argv.slice(1, -1).includes(image))
    throw new DockerRuntimeError(
      'INVALID_PLAN',
      'Docker worker image must appear only as the final argument.',
    );
}

/** Resolves when the container stops running; stays pending if it cannot be watched. */
function watchDockerExit(containerId: string, options: NormalizedRuntimeOptions): Promise<string> {
  return new Promise<string>((resolve) => {
    let output = '';
    try {
      const child = spawnDocker(options, ['wait', containerId]);
      child.stdout?.on('data', (chunk: unknown) => {
        output = `${output}${String(chunk)}`.slice(-32);
      });
      child.stderr?.on('data', () => undefined);
      child.once('error', () => undefined);
      child.once('close', () => {
        const status = output.trim();
        resolve(
          /^[0-9]+$/.test(status)
            ? `worker container exited with status ${status}`
            : 'worker container is gone',
        );
      });
    } catch {
      // Exit is still detected through the worker connection and the health probe.
    }
  });
}

export interface DockerCommandRunner {
  (argv: readonly string[]): Promise<{ code: number | null; stdout: string; stderr: string }>;
}

/** Bounded, shell-free runner for housekeeping commands outside the launch plan. */
export function createDockerCommandRunner(options: DockerCliRuntimeOptions): DockerCommandRunner {
  const normalized = normalizeRuntimeOptions(options);
  return async (argv) => {
    const result = await runDockerCommand(normalized, argv, normalized.runTimeoutMs);
    return {
      code: result.timedOut ? null : result.code,
      stdout: result.stdout,
      stderr: result.stderr,
    };
  };
}

async function ensurePrivateIpcDirectory(source: string, groupId?: number): Promise<void> {
  try {
    const existing = await lstat(source);
    if (!existing.isDirectory() || existing.isSymbolicLink()) throw new Error('unsafe directory');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw new DockerRuntimeError(
        'INVALID_PLAN',
        'Docker worker IPC directory is not a private directory.',
      );
    }
    try {
      await mkdir(source, { recursive: true, mode: 0o700 });
    } catch {
      throw new DockerRuntimeError(
        'INVALID_PLAN',
        'Docker worker IPC directory could not be created.',
      );
    }
  }
  const shared = groupId !== undefined;
  try {
    if (shared) await chown(source, -1, groupId);
    await chmod(source, shared ? 0o2770 : 0o700);
    const verified = await lstat(source);
    if (
      !verified.isDirectory() ||
      verified.isSymbolicLink() ||
      (verified.mode & (shared ? 0o007 : 0o077)) !== 0 ||
      (shared && verified.gid !== groupId)
    )
      throw new Error('unsafe permissions');
  } catch {
    throw new DockerRuntimeError(
      'INVALID_PLAN',
      shared
        ? `Docker worker IPC directory permissions are unsafe, or the control process is not a member of IPC group ${groupId}.`
        : 'Docker worker IPC directory permissions are unsafe.',
    );
  }
}

export async function ensureDockerTenantVolume(
  context: DockerWorkerContext,
  volumeName: string,
  options: NormalizedRuntimeOptions,
): Promise<void> {
  if (!isTenantVolumeName(context.tenantId, volumeName)) {
    throw new DockerRuntimeError(
      'INVALID_PLAN',
      'Docker worker volume does not match the authenticated tenant context.',
    );
  }
  const applianceId = volumeApplianceId(volumeName);
  let inspected = await inspectDockerTenantVolume(volumeName, options);
  if (!inspected) {
    // An empty volume under this name would be backed up as if it were the tenant's data.
    if (options.tenantVolumes?.expected(context.tenantId, volumeName))
      throw new DockerRuntimeError(
        'DOCKER_VOLUME_FAILED',
        `Tenant volume ${volumeName} is missing. It holds the data of tenant ${context.tenantId}, so no empty volume is created in its place. Check that DOCKER_HOST is the daemon that has it, or restore the tenant from a backup.`,
      );
    const created = await runDockerCommand(
      options,
      [
        'volume',
        'create',
        '--label',
        'io.mibbeacon.volume=tenant',
        '--label',
        `io.mibbeacon.tenant-id=${context.tenantId}`,
        ...(applianceId ? ['--label', `io.mibbeacon.appliance=${applianceId}`] : []),
        volumeName,
      ],
      options.runTimeoutMs,
    );
    if (created.timedOut)
      throw new DockerRuntimeError(
        'DOCKER_VOLUME_TIMEOUT',
        `Docker tenant volume creation exceeded the ${options.runTimeoutMs}ms deadline.`,
      );
    if (created.code !== 0)
      throw commandFailure('DOCKER_VOLUME_FAILED', 'Docker tenant volume creation failed', created);
    inspected = await inspectDockerTenantVolume(volumeName, options);
  }
  if (!inspected) {
    throw new DockerRuntimeError(
      'DOCKER_VOLUME_FAILED',
      'Docker tenant volume could not be inspected after creation.',
    );
  }
  const labels = inspected.Labels;
  if (
    inspected.Name !== volumeName ||
    !isRecord(labels) ||
    labels['io.mibbeacon.volume'] !== 'tenant' ||
    labels['io.mibbeacon.tenant-id'] !== context.tenantId ||
    (applianceId !== undefined && labels['io.mibbeacon.appliance'] !== applianceId)
  ) {
    throw new DockerRuntimeError(
      'INVALID_PLAN',
      'Docker tenant volume labels do not match the authenticated tenant context.',
    );
  }
  options.tenantVolumes?.record(context.tenantId, volumeName);
}

async function inspectDockerTenantVolume(
  volumeName: string,
  options: NormalizedRuntimeOptions,
): Promise<{ Name?: unknown; Labels?: unknown } | null> {
  const result = await runDockerCommand(
    options,
    ['volume', 'inspect', '--format', '{{json .}}', volumeName],
    options.runTimeoutMs,
  );
  if (result.timedOut)
    throw new DockerRuntimeError(
      'DOCKER_VOLUME_TIMEOUT',
      `Docker tenant volume inspection exceeded the ${options.runTimeoutMs}ms deadline.`,
    );
  if (result.code !== 0) {
    if (isAlreadyGone(result)) return null;
    throw commandFailure('DOCKER_VOLUME_FAILED', 'Docker tenant volume inspection failed', result);
  }
  try {
    const parsed = JSON.parse(result.stdout.trim()) as unknown;
    return isRecord(parsed) ? parsed : null;
  } catch {
    throw new DockerRuntimeError(
      'DOCKER_VOLUME_FAILED',
      'Docker tenant volume inspection returned invalid metadata.',
    );
  }
}

function normalizeRuntimeOptions(options: DockerCliRuntimeOptions): NormalizedRuntimeOptions {
  if (
    !isRecord(options) ||
    (options.daemonTrust !== 'rootful' && options.daemonTrust !== 'rootless')
  ) {
    throw new DockerRuntimeError(
      'INVALID_OPTIONS',
      'Docker daemonTrust must explicitly be rootful or rootless.',
    );
  }
  const dockerBinary = validateDockerBinary(options.dockerBinary ?? 'docker');
  const runTimeoutMs = positiveBoundedInteger(
    options.runTimeoutMs ?? DEFAULT_RUN_TIMEOUT_MS,
    MAX_TIMEOUT_MS,
    'runTimeoutMs',
  );
  const stopTimeoutMs = positiveBoundedInteger(
    options.stopTimeoutMs ?? DEFAULT_STOP_TIMEOUT_MS,
    MAX_TIMEOUT_MS,
    'stopTimeoutMs',
  );
  const cleanupTimeoutMs = positiveBoundedInteger(
    options.cleanupTimeoutMs ?? DEFAULT_CLEANUP_TIMEOUT_MS,
    MAX_TIMEOUT_MS,
    'cleanupTimeoutMs',
  );
  const killGraceMs = positiveBoundedInteger(
    options.killGraceMs ?? DEFAULT_KILL_GRACE_MS,
    MAX_KILL_GRACE_MS,
    'killGraceMs',
  );
  const maxOutputBytes = positiveBoundedInteger(
    options.maxOutputBytes ?? DEFAULT_MAX_OUTPUT_BYTES,
    MAX_OUTPUT_BYTES,
    'maxOutputBytes',
  );
  return {
    daemonTrust: options.daemonTrust,
    dockerBinary,
    spawnProcess: options.spawnProcess ?? spawn,
    runTimeoutMs,
    stopTimeoutMs,
    cleanupTimeoutMs,
    killGraceMs,
    maxOutputBytes,
    tenantVolumes: options.tenantVolumes,
  };
}

function validateDockerBinary(value: string): string {
  if (
    typeof value !== 'string' ||
    value.length === 0 ||
    value.includes('\0') ||
    /\s/.test(value) ||
    value.includes('\\')
  ) {
    throw new DockerRuntimeError(
      'INVALID_BINARY',
      'Docker binary must be a shell-free command name or absolute path.',
    );
  }
  if (value === 'docker' || value === 'docker.exe') return value;
  if (
    !isAbsolute(value) ||
    value.split('/').includes('..') ||
    !/^docker(?:\.exe)?$/i.test(basename(value))
  ) {
    throw new DockerRuntimeError(
      'INVALID_BINARY',
      'Docker binary must be docker or an absolute path ending in docker.',
    );
  }
  return value;
}

function validateWorkerContext(context: DockerWorkerContext, plan: DockerLaunchPlan): void {
  if (
    !isRecord(context) ||
    typeof context.tenantId !== 'string' ||
    !TENANT_ID.test(context.tenantId) ||
    !Number.isSafeInteger(context.generation) ||
    context.generation <= 0
  ) {
    throw new DockerRuntimeError(
      'WORKER_CONTEXT_REQUIRED',
      'Docker worker context must contain a valid tenant UUID and generation.',
    );
  }
  const name = expectValueOption([...plan.argv], '--name');
  if (!MANAGED_NAME.test(name) || !name.endsWith(`-${context.tenantId}`)) {
    throw new DockerRuntimeError(
      'WORKER_CONTEXT_REQUIRED',
      'Docker worker context does not match the tenant-scoped container name.',
    );
  }
}

function expectOption(argv: readonly string[], option: string, expected: string): void {
  if (
    argv.filter((argument) => argument === option).length !== 1 ||
    expectValueOption(argv, option) !== expected
  ) {
    throw new DockerRuntimeError(
      'INVALID_PLAN',
      `Docker worker plan requires ${option} ${expected}.`,
    );
  }
}

function expectValueOption(argv: readonly string[], option: string): string {
  const indexes = argv.flatMap((argument, index) => (argument === option ? [index] : []));
  const index = indexes[0];
  if (index === undefined || indexes.length !== 1)
    throw new DockerRuntimeError(
      'INVALID_PLAN',
      `Docker worker plan requires one ${option} option.`,
    );
  const value = argv[index + 1];
  if (!value || value.startsWith('-') || value.includes('\0') || /\s/.test(value)) {
    throw new DockerRuntimeError('INVALID_PLAN', `${option} has an invalid value.`);
  }
  return value;
}

function repeatedOptionValues(argv: readonly string[], option: string): string[] {
  const values: string[] = [];
  for (let index = 0; index < argv.length; index += 1) {
    if (argv[index] !== option) continue;
    const value = argv[index + 1];
    if (!value || value.startsWith('-') || value.includes('\0') || /\s/.test(value)) {
      throw new DockerRuntimeError('INVALID_PLAN', `${option} has an invalid value.`);
    }
    values.push(value);
    index += 1;
  }
  return values;
}

function parseDetachedContainerId(stdout: string): string {
  const value = stdout.trim();
  if (!CONTAINER_ID.test(value)) {
    throw new DockerRuntimeError(
      'DOCKER_OUTPUT_INVALID',
      'Docker detached run did not return exactly one container ID.',
    );
  }
  return value;
}

async function stopDockerContainer(
  containerId: string,
  options: NormalizedRuntimeOptions,
): Promise<void> {
  if (!CONTAINER_ID.test(containerId))
    throw new DockerRuntimeError('DOCKER_STOP_FAILED', 'Docker container ID is invalid.');
  const stopSeconds = Math.max(1, Math.ceil(options.stopTimeoutMs / 1000));
  let stopFailure: DockerRuntimeError | undefined;
  try {
    const result = await runDockerCommand(
      options,
      ['stop', '--time', String(stopSeconds), containerId],
      options.stopTimeoutMs,
    );
    if (result.timedOut) {
      stopFailure = new DockerRuntimeError(
        'DOCKER_STOP_TIMEOUT',
        `Docker stop exceeded the ${options.stopTimeoutMs}ms deadline.`,
      );
    } else if (result.code !== 0 && !isAlreadyGone(result)) {
      stopFailure = commandFailure('DOCKER_STOP_FAILED', 'Docker stop failed', result);
    }
  } catch (error) {
    stopFailure = asRuntimeError(error, 'DOCKER_STOP_FAILED', 'Docker stop could not be started.');
  }

  let cleanupFailure: DockerRuntimeError | undefined;
  try {
    const result = await runDockerCommand(
      options,
      ['rm', '--force', containerId],
      options.cleanupTimeoutMs,
    );
    if (result.timedOut) {
      cleanupFailure = new DockerRuntimeError(
        'DOCKER_CLEANUP_TIMEOUT',
        `Docker cleanup exceeded the ${options.cleanupTimeoutMs}ms deadline.`,
      );
    } else if (result.code !== 0 && !isAlreadyGone(result)) {
      cleanupFailure = commandFailure('DOCKER_CLEANUP_FAILED', 'Docker cleanup failed', result);
    }
  } catch (error) {
    cleanupFailure = asRuntimeError(
      error,
      'DOCKER_CLEANUP_FAILED',
      'Docker cleanup could not be started.',
    );
  }

  if (cleanupFailure) throw cleanupFailure;
  if (stopFailure) throw stopFailure;
}

async function runDockerCommand(
  options: NormalizedRuntimeOptions,
  argv: readonly string[],
  timeoutMs: number,
): Promise<DockerCommandResult> {
  const child = spawnDocker(options, argv);
  return new Promise<DockerCommandResult>((resolve, reject) => {
    let settled = false;
    let timedOut = false;
    let killTimeout: ReturnType<typeof setTimeout> | undefined;
    let stdout = '';
    let stderr = '';

    const append = (current: string, chunk: unknown): string => {
      if (current.length >= options.maxOutputBytes) return current;
      const text =
        typeof chunk === 'string' ? chunk : Buffer.from(chunk as Uint8Array).toString('utf8');
      return current + text.slice(0, options.maxOutputBytes - current.length);
    };
    const finish = (result: DockerCommandOutcome): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      if (killTimeout) clearTimeout(killTimeout);
      resolve({ ...result, stdout, stderr });
    };
    const kill = (signal: NodeJS.Signals): void => {
      try {
        child.kill(signal);
      } catch {
        /* The process may have exited between timeout and kill. */
      }
    };

    child.stdout?.on('data', (chunk: unknown) => {
      stdout = append(stdout, chunk);
    });
    child.stderr?.on('data', (chunk: unknown) => {
      stderr = append(stderr, chunk);
    });
    child.once('error', (error: Error) => {
      if (!settled)
        reject(
          new DockerRuntimeError('DOCKER_SPAWN_FAILED', `Docker process error: ${error.message}`),
        );
      settled = true;
      clearTimeout(timeout);
      if (killTimeout) clearTimeout(killTimeout);
    });
    child.once('close', (code: number | null, signal: NodeJS.Signals | null) =>
      finish({ code, signal, timedOut }),
    );

    const timeout = setTimeout(() => {
      if (settled) return;
      timedOut = true;
      kill('SIGTERM');
      killTimeout = setTimeout(() => {
        if (settled) return;
        kill('SIGKILL');
        finish({ code: null, signal: 'SIGKILL', timedOut: true });
      }, options.killGraceMs);
    }, timeoutMs);
  });
}

function spawnDocker(options: NormalizedRuntimeOptions, argv: readonly string[]): ChildProcess {
  const spawnOptions: SpawnOptions = {
    shell: false,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  };
  try {
    return options.spawnProcess(options.dockerBinary, [...argv], spawnOptions);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'unknown spawn error';
    throw new DockerRuntimeError(
      'DOCKER_SPAWN_FAILED',
      `Docker process could not be started: ${message}`,
    );
  }
}

function commandFailure(
  code: Extract<
    DockerRuntimeErrorCode,
    'DOCKER_RUN_FAILED' | 'DOCKER_VOLUME_FAILED' | 'DOCKER_STOP_FAILED' | 'DOCKER_CLEANUP_FAILED'
  >,
  label: string,
  result: DockerCommandResult,
): DockerRuntimeError {
  const detail = result.stderr.trim().slice(0, 512);
  return new DockerRuntimeError(
    code,
    detail ? `${label}: ${detail}` : `${label} with exit code ${String(result.code)}.`,
  );
}

function asRuntimeError(
  error: unknown,
  code: DockerRuntimeErrorCode,
  fallback: string,
): DockerRuntimeError {
  if (error instanceof DockerRuntimeError) return error;
  const detail = error instanceof Error ? error.message : fallback;
  return new DockerRuntimeError(code, detail);
}

function isAlreadyGone(result: DockerCommandResult): boolean {
  return /no such (?:container|volume)|not found|is not running|already stopped|removal of container \S+ is already in progress/i.test(
    `${result.stdout}\n${result.stderr}`,
  );
}

function positiveBoundedInteger(value: number, maximum: number, name: string): number {
  if (!Number.isSafeInteger(value) || value <= 0 || value > maximum) {
    throw new DockerRuntimeError(
      'INVALID_OPTIONS',
      `${name} must be a positive integer no greater than ${maximum}.`,
    );
  }
  return value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
