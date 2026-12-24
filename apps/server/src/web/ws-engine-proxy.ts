import {
  createEngineProxy,
  type EngineAPI,
  type EngineEvent,
  type BridgeResult,
} from '@mibbeacon/core/client';

interface ResultMessage {
  type: 'result';
  id: number;
  result: BridgeResult;
}
interface EventMessage {
  type: 'event';
  event: EngineEvent;
}

export function omitTrailingUndefined(args: readonly unknown[]): unknown[] {
  let end = args.length;
  while (end > 0 && args[end - 1] === undefined) end -= 1;
  return args.slice(0, end);
}

const SESSION_ROTATION_GRACE_MS = 1_000;

export type EngineSocketState = 'connecting' | 'ready' | 'lost' | 'unauthenticated';

export interface EngineSocketOptions {
  url: string;
  csrfToken: string;
  onState: (state: EngineSocketState) => void;
  createSocket?: (url: string, protocols: string[]) => WebSocket;
  /** Tells an expired session apart from an unreachable server. */
  isSignedIn?: () => Promise<boolean>;
}

/**
 * Browser-side EngineAPI over one authenticated, tenant-bound socket. A lost socket is
 * final: the caller opens a new one, which makes the UI reload the tenant state.
 */
export function makeEngineSocket(options: EngineSocketOptions): {
  engine: EngineAPI;
  close(): void;
} {
  const pending = new Map<number, (r: BridgeResult) => void>();
  const listeners = new Set<(e: EngineEvent) => void>();
  let nextId = 1;
  let closedByOwner = false;
  let over = false;
  const unavailable: BridgeResult = {
    ok: false,
    error: { code: 'SOCKET_ERROR', message: 'server connection lost' },
  };
  const create = options.createSocket ?? ((url, protocols) => new WebSocket(url, protocols));
  const ws = create(options.url, [
    'mibbeacon.v1',
    `mibbeacon.csrf.${options.csrfToken}`,
  ]);
  let settle!: () => void;
  const ready = new Promise<void>((resolve) => {
    settle = resolve;
  });
  options.onState('connecting');

  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data as string) as ResultMessage | EventMessage | { type: 'ready' };
    if (msg.type === 'result') {
      pending.get(msg.id)?.(msg.result);
      pending.delete(msg.id);
    } else if (msg.type === 'event') {
      for (const l of listeners) l(msg.event);
    } else if (msg.type === 'ready') {
      settle();
      options.onState('ready');
    }
  });
  ws.addEventListener('close', (event) => {
    over = true;
    settle();
    // Reject in-flight calls so the UI shows an error instead of hanging.
    for (const resolve of pending.values()) resolve(unavailable);
    pending.clear();
    if (closedByOwner) return;
    const unauthenticated = event.code === 4401;
    const check = () => (options.isSignedIn?.() ?? Promise.resolve(!unauthenticated)).catch(() => true);
    void check()
      .then(async (signedIn) => {
        if (signedIn || !unauthenticated) return signedIn;
        // Turning on the second factor replaces the session. The socket of the old one can
        // close before the browser holds the new cookie, so ask once more.
        await new Promise((resolve) => setTimeout(resolve, SESSION_ROTATION_GRACE_MS));
        return check();
      })
      .then((signedIn) => {
        if (!closedByOwner) options.onState(signedIn ? 'lost' : 'unauthenticated');
      });
  });

  return {
    engine: createEngineProxy({
      async invoke(method, ...args) {
        await ready;
        if (over || closedByOwner) return unavailable;
        const id = nextId++;
        return new Promise<BridgeResult>((resolve) => {
          pending.set(id, resolve);
          ws.send(JSON.stringify({ type: 'call', id, method, args: omitTrailingUndefined(args) }));
        });
      },
      subscribe(listener) {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    }),
    close() {
      closedByOwner = true;
      settle();
      ws.close();
    },
  };
}
