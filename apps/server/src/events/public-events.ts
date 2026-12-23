/**
 * `/api/v1/events`: the documented, redacted event stream. One tenant is bound at the
 * handshake; clients choose topics, never engine channels.
 */
import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocket, WebSocketServer } from 'ws';

import { parseMessage } from './message';
import { EVENT_TOPICS, type EventTopic, type TenantEventHub } from './tenant-events';

export const EVENTS_PATH = '/api/v1/events';
export const EVENTS_PROTOCOL = 'mibbeacon.events.v1';
export const CLOSE_UNAUTHENTICATED = 4401;
export const CLOSE_SLOW_CONSUMER = 4408;
export const CLOSE_UNAVAILABLE = 4503;

export interface PublicEventOptions {
  readonly hub: TenantEventHub;
  /**
   * Authenticates the handshake. Returns a cheap re-check of the same credential, or null
   * when it may not read this tenant.
   */
  readonly authorize: (
    request: IncomingMessage,
    tenantId: string,
  ) => Promise<(() => boolean) | null>;
  readonly maxBufferedBytes?: number;
  readonly checkIntervalMs?: number;
  readonly maxConnectionsPerTenant?: number;
}

/** Request targets such as `//` are not URLs; a parse error must not leave the handler. */
function parseTarget(target: string | undefined): URL | null {
  try {
    return new URL(target ?? '/', 'http://localhost');
  } catch {
    return null;
  }
}

export function createPublicEventServer(options: PublicEventOptions) {
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 4 * 1024,
    handleProtocols: (protocols) => (protocols.has(EVENTS_PROTOCOL) ? EVENTS_PROTOCOL : false),
  });
  const connections = new Map<string, number>();

  function handleUpgrade(request: IncomingMessage, socket: Duplex, head: Buffer): boolean {
    const url = parseTarget(request.url);
    if (!url || url.pathname !== EVENTS_PATH) return false;
    socket.on('error', () => socket.destroy());
    const reject = (status: string) =>
      socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
    const tenantId = url.searchParams.get('tenantId') ?? '';
    // Only the tenant travels in the URL; credentials are headers or cookies.
    if (!tenantId || [...url.searchParams.keys()].some((key) => key !== 'tenantId')) {
      reject('400 Bad Request');
      return true;
    }
    void options
      .authorize(request, tenantId)
      .then((stillAllowed) => {
        if (!stillAllowed) return void reject('404 Not Found');
        if ((connections.get(tenantId) ?? 0) >= (options.maxConnectionsPerTenant ?? 50))
          return void reject('429 Too Many Requests');
        wss.handleUpgrade(request, socket, head, (ws) => serve(ws, stillAllowed, tenantId));
      })
      .catch((error: unknown) =>
        reject(
          (error as { status?: number } | null)?.status === 429
            ? '429 Too Many Requests'
            : '500 Internal Server Error',
        ),
      );
    return true;
  }

  function serve(ws: WebSocket, stillAllowed: () => boolean, tenantId: string): void {
    connections.set(tenantId, (connections.get(tenantId) ?? 0) + 1);
    let topics = new Set<EventTopic>();
    let subscription: { close(): void } | null = null;
    let subscribing = false;
    let alive = true;
    const send = (message: unknown) => {
      if (ws.readyState !== WebSocket.OPEN) return;
      // A slow reader is disconnected and resumes from its cursor; memory stays bounded.
      if (ws.bufferedAmount > (options.maxBufferedBytes ?? 1024 * 1024))
        return ws.close(CLOSE_SLOW_CONSUMER);
      ws.send(JSON.stringify(message));
    };
    let ticks = 0;
    const interval = options.checkIntervalMs ?? 5_000;
    // A failing check (closed or busy database) refuses; it never ends the process.
    const allowed = () => {
      try {
        return stillAllowed();
      } catch {
        return false;
      }
    };
    const timer = setInterval(() => {
      if (!allowed()) return ws.close(CLOSE_UNAUTHENTICATED);
      ticks += interval;
      if (ticks < 30_000) return;
      ticks = 0;
      if (!alive) return ws.terminate();
      alive = false;
      ws.ping();
      send({ type: 'heartbeat', timestamp: Date.now() });
    }, interval);

    ws.on('pong', () => {
      alive = true;
    });
    ws.on('error', () => ws.terminate());
    ws.on('close', () => {
      clearInterval(timer);
      subscription?.close();
      const open = (connections.get(tenantId) ?? 1) - 1;
      if (open > 0) connections.set(tenantId, open);
      else connections.delete(tenantId);
    });
    ws.on('message', (raw) => {
      const message = parseMessage(raw.toString()) as {
        type?: unknown;
        topics?: unknown;
        cursor?: unknown;
      } | null;
      if (!message) return send({ type: 'error', code: 'invalid_message' });
      const requested = Array.isArray(message.topics) ? message.topics : [];
      if (
        message.type !== 'subscribe' ||
        subscribing ||
        requested.length === 0 ||
        !requested.every((topic) => (EVENT_TOPICS as readonly unknown[]).includes(topic))
      )
        return send({ type: 'error', code: 'invalid_message' });
      subscribing = true;
      topics = new Set(requested as EventTopic[]);
      const cursor = typeof message.cursor === 'string' ? message.cursor : undefined;
      void options.hub
        .subscribe(
          tenantId,
          (event) => {
            // Revocation takes effect before the next event, not at the next interval.
            if (!allowed()) return ws.close(CLOSE_UNAUTHENTICATED);
            if (!event) return ws.close(CLOSE_UNAVAILABLE);
            if (topics.has(event.topic)) send({ type: 'event', event });
          },
          cursor,
        )
        .then((result) => {
          if (ws.readyState !== WebSocket.OPEN) return result.close();
          subscription = result;
          send({ type: 'subscribed', cursor: result.cursor, topics: [...topics] });
          if (result.replay === null)
            return send({ type: 'resync_required', cursor: result.cursor });
          for (const event of result.replay)
            if (topics.has(event.topic)) send({ type: 'event', event });
        })
        .catch(() => ws.close(CLOSE_UNAVAILABLE));
    });
  }

  return {
    handleUpgrade,
    close() {
      for (const client of wss.clients) client.close(1001);
      wss.close();
    },
  };
}
