/**
 * One subscription per tenant worker, fanned out to API consumers: a redacted, replayable
 * envelope stream for clients and the raw events for server-side operation tracking.
 */
import { randomUUID } from 'node:crypto';
import type { TenantEngineGateway } from '../api/engine-gateway';

export const EVENT_TOPICS = [
  'operations',
  'traps',
  'tools',
  'mibs',
  'resolver',
  'automation',
] as const;
export type EventTopic = (typeof EVENT_TOPICS)[number];

const TOPIC_BY_CHANNEL: Readonly<Record<string, EventTopic>> = {
  ops: 'operations',
  traps: 'traps',
  tools: 'tools',
  'live-mibs': 'mibs',
  'mib-workspace': 'mibs',
  resolver: 'resolver',
  automation: 'automation',
};
/** Payload fields that identify or summarize, and never carry device data or source text. */
const SAFE_FIELDS = ['id', 'runId', 'profileId', 'jobId', 'state', 'status', 'count', 'running'];

export interface EventEnvelope {
  readonly id: string;
  readonly tenantId: string;
  readonly topic: EventTopic;
  readonly kind: string;
  readonly resourceId: string | null;
  readonly revision: number;
  readonly timestamp: number;
  readonly payload: Readonly<Record<string, unknown>>;
}

export interface RawEngineEvent {
  readonly channel?: string;
  readonly kind?: string;
  readonly handleId?: string;
  readonly payload?: unknown;
}

/** A null envelope means the worker was replaced and the consumer must resynchronize. */
export type EventListener = (envelope: EventEnvelope | null) => void;
export interface TenantEventSubscription {
  /** Missed events, or null when the cursor can no longer be replayed. */
  readonly replay: readonly EventEnvelope[] | null;
  readonly cursor: string;
  close(): void;
}

interface TenantStream {
  epoch: string;
  sequence: number;
  generation: number | null;
  buffer: EventEnvelope[];
  listeners: Set<EventListener>;
  raw: Set<(event: RawEngineEvent | null) => void>;
  unsubscribe: (() => Promise<void>) | null;
  attaching: Promise<void> | null;
}

export class TenantEventHub {
  private readonly streams = new Map<string, TenantStream>();
  private readonly timer: ReturnType<typeof setInterval>;

  constructor(
    private readonly gateway: TenantEngineGateway,
    private readonly options: { bufferSize?: number; checkIntervalMs?: number } = {},
  ) {
    this.timer = setInterval(() => guarded(() => this.check()), options.checkIntervalMs ?? 2_000);
    this.timer.unref?.();
  }

  async subscribe(
    tenantId: string,
    listener: EventListener,
    cursor?: string,
  ): Promise<TenantEventSubscription> {
    const stream = await this.attach(tenantId);
    let replay: EventEnvelope[] | null = [];
    if (cursor) {
      const [epoch, position] = cursor.split('.');
      const sequence = Number(position);
      const oldest = stream.buffer[0]?.revision ?? stream.sequence + 1;
      replay =
        epoch === stream.epoch &&
        Number.isSafeInteger(sequence) &&
        sequence >= oldest - 1 &&
        sequence <= stream.sequence
          ? stream.buffer.filter((event) => event.revision > sequence)
          : null;
    }
    stream.listeners.add(listener);
    return {
      replay,
      cursor: `${stream.epoch}.${stream.sequence}`,
      close: () => stream.listeners.delete(listener),
    };
  }

  /** Raw engine events; a null event means the worker was replaced and state is unknown. */
  async observe(
    tenantId: string,
    listener: (event: RawEngineEvent | null) => void,
  ): Promise<() => void> {
    const stream = await this.attach(tenantId);
    stream.raw.add(listener);
    return () => stream.raw.delete(listener);
  }

  close(): void {
    clearInterval(this.timer);
    for (const stream of this.streams.values()) void stream.unsubscribe?.().catch(() => undefined);
    this.streams.clear();
  }

  private async attach(tenantId: string): Promise<TenantStream> {
    let stream = this.streams.get(tenantId);
    if (!stream) {
      stream = {
        epoch: randomUUID().slice(0, 8),
        sequence: 0,
        generation: null,
        buffer: [],
        listeners: new Set(),
        raw: new Set(),
        unsubscribe: null,
        attaching: null,
      };
      this.streams.set(tenantId, stream);
    }
    const current = stream;
    const generation = this.gateway.generation(tenantId);
    if (current.unsubscribe && generation !== null && generation === current.generation)
      return current;
    current.attaching ??= (async () => {
      const replaced = current.unsubscribe !== null;
      await current.unsubscribe?.().catch(() => undefined);
      current.unsubscribe = null;
      if (replaced) this.reset(current);
      const subscription = await this.gateway.subscribe(tenantId, (event) =>
        guarded(() => this.publish(tenantId, current, event as RawEngineEvent)),
      );
      current.generation = subscription.generation;
      current.unsubscribe = subscription.unsubscribe;
    })().finally(() => {
      current.attaching = null;
    });
    await current.attaching;
    return current;
  }

  /** A new epoch makes every old cursor require a resync. */
  private reset(stream: TenantStream): void {
    stream.epoch = randomUUID().slice(0, 8);
    stream.sequence = 0;
    stream.buffer = [];
    for (const listener of stream.raw) guarded(() => listener(null));
  }

  private check(): void {
    for (const [tenantId, stream] of this.streams) {
      if (!stream.unsubscribe || this.gateway.generation(tenantId) === stream.generation) continue;
      const lost = stream.unsubscribe;
      stream.unsubscribe = null;
      void lost().catch(() => undefined);
      this.reset(stream);
      // Consumers reconnect and resynchronize against the replacement worker.
      for (const listener of stream.listeners) guarded(() => listener(null));
      stream.listeners.clear();
      stream.raw.clear();
      this.streams.delete(tenantId);
    }
  }

  private publish(tenantId: string, stream: TenantStream, event: RawEngineEvent): void {
    for (const listener of stream.raw) guarded(() => listener(event));
    const topic = TOPIC_BY_CHANNEL[event.channel ?? ''];
    if (!topic) return;
    stream.sequence += 1;
    const envelope: EventEnvelope = {
      id: `${stream.epoch}.${stream.sequence}`,
      tenantId,
      topic,
      kind: String(event.kind ?? 'changed'),
      resourceId: resourceOf(event),
      revision: stream.sequence,
      timestamp: Date.now(),
      payload: redact(event.payload),
    };
    stream.buffer.push(envelope);
    if (stream.buffer.length > (this.options.bufferSize ?? 500)) stream.buffer.shift();
    for (const listener of stream.listeners) guarded(() => listener(envelope));
  }
}

/** Runs from timers and worker messages, where a throw would end the process. */
function guarded(operation: () => void): void {
  try {
    operation();
  } catch (error) {
    console.error(
      `Tenant event delivery failed: ${error instanceof Error ? error.message : 'unknown error'}`,
    );
  }
}

function resourceOf(event: RawEngineEvent): string | null {
  if (event.handleId) return event.handleId;
  const id = (event.payload as { id?: unknown } | null | undefined)?.id;
  return typeof id === 'string' ? id : null;
}

function redact(payload: unknown): Record<string, unknown> {
  if (Array.isArray(payload)) return { count: payload.length };
  if (!payload || typeof payload !== 'object') return {};
  const record = payload as Record<string, unknown>;
  const summary: Record<string, unknown> = {};
  for (const field of SAFE_FIELDS) {
    const value = record[field];
    if (['string', 'number', 'boolean'].includes(typeof value))
      summary[field] = typeof value === 'string' ? value.slice(0, 80) : value;
  }
  return summary;
}
