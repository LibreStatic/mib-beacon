import { randomUUID } from 'node:crypto';

import {
  WORKER_METHODS,
  type WorkerChannel,
  type WorkerEventMessage,
  type WorkerMethod,
  type WorkerRequestMessage,
  type WorkerResultMessage,
  type WorkerSubscribeMessage,
  type WorkerUnsubscribeMessage,
} from './protocol';
import type { Supervisor } from './supervisor';

export interface TenantAuthorizationContext {
  readonly applianceAdmin?: boolean;
  readonly tenantIds?: readonly string[];
}

export interface TenantEngineTransport {
  request(message: WorkerRequestMessage, signal?: AbortSignal): Promise<WorkerResultMessage>;
  cancel?(message: WorkerRequestMessage): Promise<void> | void;
  subscribe?(message: WorkerSubscribeMessage, onEvent: (event: WorkerEventMessage) => void): Promise<void> | void;
  unsubscribe?(message: WorkerUnsubscribeMessage): Promise<void> | void;
}

export interface TenantEngineCallOptions {
  readonly requestId?: string;
  readonly sideEffectful?: boolean;
  readonly signal?: AbortSignal;
}

export interface TenantEngineSubscription {
  readonly subscriptionId: string;
  unsubscribe(): Promise<void>;
}

export class TenantEngineClientError extends Error {
  constructor(readonly code: TenantEngineClientErrorCode, message: string) {
    super(message);
    this.name = 'TenantEngineClientError';
  }
}

export type TenantEngineClientErrorCode =
  | 'UNAUTHORIZED'
  | 'ABORTED'
  | 'STALE_RESULT'
  | 'UNCERTAIN'
  | 'TRANSPORT'
  | 'WORKER_ERROR'
  | 'SUBSCRIPTION';

interface ChannelSubscription {
  readonly wireId: string;
  readonly generation: number;
  readonly listeners: Map<string, (payload: unknown, event: WorkerEventMessage) => void>;
}

/** Typed API-facing boundary; raw worker messages never escape this class. */
export class TenantEngineClient {
  private readonly channels = new Map<string, ChannelSubscription>();

  constructor(
    private readonly supervisor: Supervisor,
    private readonly transport: TenantEngineTransport,
  ) {}

  async call(
    auth: TenantAuthorizationContext,
    tenantId: string,
    method: WorkerMethod,
    args: readonly unknown[] = [],
    options: TenantEngineCallOptions = {},
  ): Promise<unknown> {
    this.assertAuthorized(auth, tenantId);
    if (!WORKER_METHODS.includes(method)) throw new TenantEngineClientError('WORKER_ERROR', 'Worker method is not available through the typed client.');
    const lease = this.supervisor.acquireRequest(tenantId);
    const request: WorkerRequestMessage = {
      protocolVersion: 1,
      type: 'request',
      tenantId,
      generation: lease.generation,
      requestId: options.requestId ?? randomUUID(),
      method,
      args,
    };
    let abortHandler: (() => void) | undefined;
    try {
      if (options.signal?.aborted) throw new TenantEngineClientError('ABORTED', 'Worker request was aborted before dispatch.');
      const requestPromise = this.transport.request(request, options.signal);
      const result = await this.raceAbort(requestPromise, options.signal, () => {
        abortHandler = () => { void this.transport.cancel?.(request); };
        abortHandler();
      });
      this.assertFreshResult(result, request);
      if (!result.ok) throw new TenantEngineClientError('WORKER_ERROR', result.error?.message ?? 'Worker request failed.');
      return result.result;
    } catch (error) {
      if (error instanceof TenantEngineClientError) throw error;
      if (options.sideEffectful) throw new TenantEngineClientError('UNCERTAIN', 'The worker outcome is uncertain; reconcile before retrying.');
      throw new TenantEngineClientError('TRANSPORT', 'The tenant worker transport failed.');
    } finally {
      if (abortHandler && options.signal) options.signal.removeEventListener('abort', abortHandler);
      lease.release();
    }
  }

  async subscribe(
    auth: TenantAuthorizationContext,
    tenantId: string,
    channel: WorkerChannel,
    listener: (payload: unknown, event: WorkerEventMessage) => void,
  ): Promise<TenantEngineSubscription> {
    this.assertAuthorized(auth, tenantId);
    if (!this.transport.subscribe) throw new TenantEngineClientError('SUBSCRIPTION', 'Worker event transport is not configured.');
    const key = `${tenantId}\0${channel}`;
    let channelSubscription = this.channels.get(key);
    const subscriptionId = randomUUID();
    const worker = this.supervisor.getWorker(tenantId);
    if (!worker || worker.state !== 'ready') throw new TenantEngineClientError('SUBSCRIPTION', 'Tenant worker is not ready.');
    // A replaced worker knows nothing about subscriptions of its predecessor.
    if (channelSubscription && channelSubscription.generation !== worker.generation) {
      this.channels.delete(key);
      channelSubscription = undefined;
    }
    if (!channelSubscription) {
      channelSubscription = {
        wireId: randomUUID(),
        generation: worker.generation,
        listeners: new Map(),
      };
      const message: WorkerSubscribeMessage = {
        protocolVersion: 1,
        type: 'subscribe',
        tenantId,
        generation: worker.generation,
        subscriptionId: channelSubscription.wireId,
        channel,
      };
      this.supervisor.addSubscriber(tenantId, subscriptionId);
      // Registered before the await so a concurrent subscriber joins this channel.
      this.channels.set(key, channelSubscription);
      try {
        await this.transport.subscribe(message, (event) => this.routeEvent(key, event));
      } catch {
        this.channels.delete(key);
        this.supervisor.removeSubscriber(tenantId, subscriptionId);
        throw new TenantEngineClientError('SUBSCRIPTION', 'The tenant worker subscription failed.');
      }
    } else {
      this.supervisor.addSubscriber(tenantId, subscriptionId);
    }
    channelSubscription.listeners.set(subscriptionId, listener);
    let active = true;
    return {
      subscriptionId,
      unsubscribe: async () => {
        if (!active) return;
        active = false;
        channelSubscription!.listeners.delete(subscriptionId);
        if (this.supervisor.getWorker(tenantId))
          this.supervisor.removeSubscriber(tenantId, subscriptionId);
        if (channelSubscription!.listeners.size > 0) return;
        if (this.channels.get(key) !== channelSubscription) return;
        this.channels.delete(key);
        if (this.transport.unsubscribe) {
          await this.transport.unsubscribe({
            protocolVersion: 1,
            type: 'unsubscribe',
            tenantId,
            generation: channelSubscription!.generation,
            subscriptionId: channelSubscription!.wireId,
          });
        }
      },
    };
  }

  private routeEvent(key: string, event: WorkerEventMessage): void {
    const channelSubscription = this.channels.get(key);
    if (!channelSubscription || event.subscriptionId !== channelSubscription.wireId || event.generation !== channelSubscription.generation) return;
    const separator = key.indexOf('\0');
    if (separator <= 0 || event.tenantId !== key.slice(0, separator) || event.channel !== key.slice(separator + 1)) return;
    for (const listener of channelSubscription.listeners.values()) listener(event.payload, event);
  }

  private assertFreshResult(result: WorkerResultMessage, request: WorkerRequestMessage): void {
    if (result.tenantId !== request.tenantId || result.generation !== request.generation || result.requestId !== request.requestId) {
      throw new TenantEngineClientError('STALE_RESULT', 'Worker result belongs to a stale tenant or generation.');
    }
  }

  private assertAuthorized(auth: TenantAuthorizationContext, tenantId: string): void {
    if (auth.applianceAdmin === true || auth.tenantIds?.includes(tenantId)) return;
    throw new TenantEngineClientError('UNAUTHORIZED', 'The caller is not authorized for this tenant.');
  }

  private async raceAbort<T>(promise: Promise<T>, signal: AbortSignal | undefined, onAbort: () => void): Promise<T> {
    if (!signal) return promise;
    let listener: (() => void) | undefined;
    const aborted = new Promise<never>((_, reject) => {
      listener = () => { onAbort(); reject(new TenantEngineClientError('ABORTED', 'Worker request was aborted.')); };
      signal.addEventListener('abort', listener, { once: true });
    });
    try {
      return await Promise.race([promise, aborted]);
    } finally {
      if (listener) signal.removeEventListener('abort', listener);
    }
  }
}
