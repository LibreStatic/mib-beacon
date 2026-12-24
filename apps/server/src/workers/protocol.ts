export const WORKER_PROTOCOL_VERSION = 1 as const;
export const MAX_WORKER_MESSAGE_BYTES = 1 * 1024 * 1024;
/**
 * Ceiling for the engine socket of a running tenant worker: a validated 50 MiB text batch
 * grows when JSON encoded, and engine results can be large.
 */
export const MAX_WORKER_FRAME_BYTES = 64 * 1024 * 1024;

export const WORKER_METHODS = [
  'health.get',
  'mibs.list',
  'mibs.search',
  'resolver.resolve',
  'automation.run',
  'tools.run',
  // Full engine surface for the authenticated per-tenant UI socket. The control plane
  // authorizes the engine method name before it reaches the worker.
  'engine.call',
  // Backup and restore. Only the supervisor's maintenance code sends it.
  'maintenance',
] as const;
export type WorkerMethod = (typeof WORKER_METHODS)[number];
export type WorkerChannel = 'engine' | 'operations' | 'automation' | 'health';

export interface WorkerBootstrapMessage {
  protocolVersion: typeof WORKER_PROTOCOL_VERSION;
  type: 'bootstrap';
  tenantId: string;
  generation: number;
  challenge: string;
  keyEnvelope: string;
}

/** Unauthenticated, non-secret announcement sent by a worker before bootstrap. */
export interface WorkerHelloMessage {
  protocolVersion: typeof WORKER_PROTOCOL_VERSION;
  type: 'hello';
  tenantId: string;
  generation: number;
  challenge: string;
  workerPublicKey: string;
}

export interface WorkerReadyMessage {
  protocolVersion: typeof WORKER_PROTOCOL_VERSION;
  type: 'ready';
  tenantId: string;
  generation: number;
  pid?: number;
}

export interface WorkerRequestMessage {
  protocolVersion: typeof WORKER_PROTOCOL_VERSION;
  type: 'request';
  tenantId: string;
  generation: number;
  requestId: string;
  method: WorkerMethod;
  args: readonly unknown[];
}

export interface WorkerCancelMessage {
  protocolVersion: typeof WORKER_PROTOCOL_VERSION;
  type: 'cancel';
  tenantId: string;
  generation: number;
  requestId: string;
}

export interface WorkerResultMessage {
  protocolVersion: typeof WORKER_PROTOCOL_VERSION;
  type: 'result';
  tenantId: string;
  generation: number;
  requestId: string;
  ok: boolean;
  result?: unknown;
  error?: { code: string; message: string };
}

export interface WorkerSubscribeMessage {
  protocolVersion: typeof WORKER_PROTOCOL_VERSION;
  type: 'subscribe';
  tenantId: string;
  generation: number;
  subscriptionId: string;
  channel: WorkerChannel;
}

export interface WorkerUnsubscribeMessage {
  protocolVersion: typeof WORKER_PROTOCOL_VERSION;
  type: 'unsubscribe';
  tenantId: string;
  generation: number;
  subscriptionId: string;
}

export interface WorkerEventMessage {
  protocolVersion: typeof WORKER_PROTOCOL_VERSION;
  type: 'event';
  tenantId: string;
  generation: number;
  subscriptionId: string;
  eventId: string;
  channel: WorkerChannel;
  payload: unknown;
}

export interface WorkerHealthMessage {
  protocolVersion: typeof WORKER_PROTOCOL_VERSION;
  type: 'health';
  tenantId: string;
  generation: number;
  state: 'starting' | 'ready' | 'draining' | 'failed';
  detail?: string;
}

export interface WorkerDrainMessage {
  protocolVersion: typeof WORKER_PROTOCOL_VERSION;
  type: 'drain';
  tenantId: string;
  generation: number;
  deadlineAt: number;
}

export interface WorkerShutdownMessage {
  protocolVersion: typeof WORKER_PROTOCOL_VERSION;
  type: 'shutdown';
  tenantId: string;
  generation: number;
  reason?: string;
}

export interface WorkerFatalMessage {
  protocolVersion: typeof WORKER_PROTOCOL_VERSION;
  type: 'fatal';
  tenantId: string;
  generation: number;
  code: string;
  message: string;
}

export type WorkerMessage =
  | WorkerHelloMessage
  | WorkerBootstrapMessage
  | WorkerReadyMessage
  | WorkerRequestMessage
  | WorkerCancelMessage
  | WorkerResultMessage
  | WorkerSubscribeMessage
  | WorkerUnsubscribeMessage
  | WorkerEventMessage
  | WorkerHealthMessage
  | WorkerDrainMessage
  | WorkerShutdownMessage
  | WorkerFatalMessage;

export class WorkerProtocolError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'WorkerProtocolError';
  }
}

export function encodeWorkerMessage(
  message: WorkerMessage,
  maxBytes = MAX_WORKER_MESSAGE_BYTES,
): string {
  validateWorkerMessage(message, maxBytes);
  let encoded: string;
  try {
    encoded = JSON.stringify(message);
  } catch {
    throw new WorkerProtocolError('INVALID_MESSAGE', 'Worker message is not JSON serializable.');
  }
  if (Buffer.byteLength(encoded, 'utf8') > maxBytes)
    throw new WorkerProtocolError(
      'MESSAGE_TOO_LARGE',
      'Worker message exceeds the configured size limit.',
    );
  return encoded;
}

export function decodeWorkerMessage(
  raw: string | Uint8Array,
  maxBytes = MAX_WORKER_MESSAGE_BYTES,
): WorkerMessage {
  const text = typeof raw === 'string' ? raw : Buffer.from(raw).toString('utf8');
  if (Buffer.byteLength(text, 'utf8') > maxBytes)
    throw new WorkerProtocolError(
      'MESSAGE_TOO_LARGE',
      'Worker message exceeds the configured size limit.',
    );
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new WorkerProtocolError('INVALID_JSON', 'Worker message is not valid JSON.');
  }
  validateWorkerMessage(value, maxBytes);
  return value as WorkerMessage;
}

export function validateWorkerMessage(
  value: unknown,
  maxBytes = MAX_WORKER_MESSAGE_BYTES,
): asserts value is WorkerMessage {
  if (!isRecord(value))
    throw new WorkerProtocolError('INVALID_MESSAGE', 'Worker message must be an object.');
  if (value.protocolVersion !== WORKER_PROTOCOL_VERSION)
    throw new WorkerProtocolError('PROTOCOL_VERSION', 'Unsupported worker protocol version.');
  if (!isTenantId(value.tenantId))
    throw new WorkerProtocolError('TENANT_MISMATCH', 'Worker message has an invalid tenant ID.');
  if (!isInteger(value.generation) || value.generation < 0)
    throw new WorkerProtocolError('INVALID_GENERATION', 'Worker generation is invalid.');
  if (typeof value.type !== 'string' || !MESSAGE_TYPES.has(value.type))
    throw new WorkerProtocolError('INVALID_TYPE', 'Unknown worker message type.');
  if (typeof value.type === 'string') validatePayload(value, value.type);
  if (maxBytes <= 0)
    throw new WorkerProtocolError('INVALID_LIMIT', 'Worker message size limit must be positive.');
}

export class WorkerProtocolState {
  private authenticated = false;
  private readonly requests = new Set<string>();
  private readonly subscriptions = new Map<string, WorkerChannel>();

  constructor(
    private readonly tenantId: string,
    private readonly generation: number,
  ) {
    if (!isTenantId(tenantId))
      throw new WorkerProtocolError('TENANT_MISMATCH', 'Worker tenant ID is invalid.');
    if (!isInteger(generation) || generation < 0)
      throw new WorkerProtocolError('INVALID_GENERATION', 'Worker generation is invalid.');
  }

  get isAuthenticated(): boolean {
    return this.authenticated;
  }
  get inFlightCount(): number {
    return this.requests.size;
  }

  acceptInbound(message: WorkerMessage): void {
    this.assertEnvelope(message);
    switch (message.type) {
      case 'hello':
        return this.fail('DIRECTION', 'Worker hello is not valid from the supervisor.');
      case 'bootstrap':
        if (this.authenticated)
          this.fail('ALREADY_AUTHENTICATED', 'Worker bootstrap was already accepted.');
        if (!message.challenge || !message.keyEnvelope)
          this.fail('INVALID_BOOTSTRAP', 'Worker bootstrap requires a challenge and key envelope.');
        this.authenticated = true;
        return;
      case 'request':
        this.requireAuthenticated();
        if (this.requests.has(message.requestId))
          this.fail('DUPLICATE_REQUEST', 'Duplicate worker request ID is already in flight.');
        this.requests.add(message.requestId);
        return;
      case 'cancel':
        this.requireAuthenticated();
        if (!this.requests.has(message.requestId))
          this.fail('STALE_REQUEST', 'Stale worker cancel does not match an in-flight request.');
        return;
      case 'subscribe':
        this.requireAuthenticated();
        if (this.subscriptions.has(message.subscriptionId))
          this.fail(
            'DUPLICATE_SUBSCRIPTION',
            'Duplicate worker subscription ID is already active.',
          );
        this.subscriptions.set(message.subscriptionId, message.channel);
        return;
      case 'unsubscribe':
        this.requireAuthenticated();
        if (!this.subscriptions.delete(message.subscriptionId))
          this.fail('STALE_SUBSCRIPTION', 'Worker subscription is not active.');
        return;
      case 'drain':
      case 'shutdown':
        this.requireAuthenticated();
        return;
      default:
        this.fail(
          'DIRECTION',
          `Worker message type ${message.type} is not valid from the supervisor.`,
        );
    }
  }

  acceptOutbound(message: WorkerMessage): void {
    this.assertEnvelope(message);
    switch (message.type) {
      case 'hello':
        if (this.authenticated)
          this.fail('ALREADY_AUTHENTICATED', 'Worker hello cannot be sent after bootstrap.');
        return;
      case 'ready':
      case 'health':
      case 'fatal':
        this.requireAuthenticated();
        return;
      case 'result':
        this.requireAuthenticated();
        if (!this.requests.delete(message.requestId))
          this.fail('STALE_RESULT', 'Stale worker result does not match an in-flight request.');
        return;
      case 'event':
        this.requireAuthenticated();
        if (this.subscriptions.get(message.subscriptionId) !== message.channel)
          this.fail('STALE_EVENT', 'Stale worker event has no active matching subscription.');
        return;
      default:
        this.fail('DIRECTION', `Worker message type ${message.type} is not valid from the worker.`);
    }
  }

  private assertEnvelope(message: WorkerMessage): void {
    validateWorkerMessage(message);
    if (message.tenantId !== this.tenantId)
      this.fail('TENANT_MISMATCH', 'Worker message tenant does not match the session.');
    if (message.generation !== this.generation)
      this.fail('STALE_GENERATION', 'Worker message belongs to a stale generation.');
  }

  private requireAuthenticated(): void {
    if (!this.authenticated)
      this.fail('UNAUTHENTICATED', 'Worker is not authenticated; bootstrap is required first.');
  }

  private fail(code: string, message: string): never {
    throw new WorkerProtocolError(code, message);
  }
}

const MESSAGE_TYPES = new Set([
  'hello',
  'bootstrap',
  'ready',
  'request',
  'cancel',
  'result',
  'subscribe',
  'unsubscribe',
  'event',
  'health',
  'drain',
  'shutdown',
  'fatal',
]);
const CHANNELS = new Set<WorkerChannel>(['engine', 'operations', 'automation', 'health']);

function validatePayload(value: Record<string, unknown>, type: string): void {
  switch (type) {
    case 'hello':
      requireString(value, 'challenge');
      requireString(value, 'workerPublicKey');
      return;
    case 'bootstrap':
      requireString(value, 'challenge');
      requireString(value, 'keyEnvelope');
      return;
    case 'request':
      requireString(value, 'requestId');
      requireStringIn(value, 'method', WORKER_METHODS);
      if (!Array.isArray(value.args)) fail('INVALID_ARGS', 'Worker request args must be an array.');
      return;
    case 'cancel':
      requireString(value, 'requestId');
      return;
    case 'result':
      requireString(value, 'requestId');
      if (typeof value.ok !== 'boolean')
        fail('INVALID_RESULT', 'Worker result ok must be boolean.');
      if (
        value.error !== undefined &&
        (!isRecord(value.error) ||
          typeof value.error.code !== 'string' ||
          typeof value.error.message !== 'string')
      )
        fail('INVALID_ERROR', 'Worker result error is invalid.');
      return;
    case 'subscribe':
      requireString(value, 'subscriptionId');
      requireStringIn(value, 'channel', [...CHANNELS]);
      return;
    case 'unsubscribe':
      requireString(value, 'subscriptionId');
      return;
    case 'event':
      requireString(value, 'subscriptionId');
      requireString(value, 'eventId');
      requireStringIn(value, 'channel', [...CHANNELS]);
      return;
    case 'health':
      requireStringIn(value, 'state', ['starting', 'ready', 'draining', 'failed']);
      return;
    case 'drain':
      if (!isFiniteNumber(value.deadlineAt))
        fail('INVALID_DEADLINE', 'Worker drain deadline is invalid.');
      return;
    case 'fatal':
      requireString(value, 'code');
      requireString(value, 'message');
      return;
    case 'ready':
      if (value.pid !== undefined && (!isInteger(value.pid) || value.pid < 0))
        fail('INVALID_PID', 'Worker PID is invalid.');
      return;
    case 'shutdown':
      if (value.reason !== undefined && typeof value.reason !== 'string')
        fail('INVALID_REASON', 'Worker shutdown reason is invalid.');
      return;
    default:
      fail('INVALID_TYPE', 'Unknown worker message type.');
  }
}

function isTenantId(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
  );
}
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function isInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value);
}
function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}
function requireString(value: Record<string, unknown>, key: string): void {
  if (typeof value[key] !== 'string' || value[key] === '')
    fail('INVALID_FIELD', `Worker field ${key} is invalid.`);
}
function requireStringIn(
  value: Record<string, unknown>,
  key: string,
  values: readonly string[],
): void {
  if (typeof value[key] !== 'string' || !values.includes(value[key]))
    fail('INVALID_FIELD', `Worker field ${key} is invalid.`);
}
function fail(code: string, message: string): never {
  throw new WorkerProtocolError(code, message);
}
