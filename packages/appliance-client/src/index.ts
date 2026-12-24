/**
 * Typed client of the appliance API, for browsers (cookie session) and automation (bearer
 * token). Operation names, paths, and types come from the generated OpenAPI contract.
 */
import { API_VERSION, OPERATIONS, type Operations } from './generated';

export { API_VERSION, OPERATIONS, type Operations };
export type OperationId = keyof Operations;
/** The protocol revision of this client, checked against the server's accepted range. */
export const CLIENT_VERSION = '1.0';

type Part<Name extends string, Value> = [Value] extends [never]
  ? { [Key in Name]?: undefined }
  : Record<never, never> extends Value
    ? { [Key in Name]?: Value }
    : { [Key in Name]: Value };

export type CallInput<Id extends OperationId> = Part<'params', Operations[Id]['params']> &
  Part<'query', Operations[Id]['query']> &
  Part<'body', Operations[Id]['body']> & {
    /** The revision last seen; required by revisioned operations. */
    ifMatch?: string | number;
    /** Reuse the same key to retry safely. One is generated when omitted. */
    idempotencyKey?: string;
    signal?: AbortSignal;
  };

export interface CallResult<Id extends OperationId> {
  data: Operations[Id]['response'];
  status: number;
  revision: string | null;
}

export class ApplianceApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly requestId: string | null = null,
    readonly details: Record<string, unknown> | undefined = undefined,
  ) {
    super(message);
    this.name = 'ApplianceApiError';
  }
  /** The request may or may not have taken effect; reconcile before retrying. */
  get uncertain(): boolean {
    return this.code === 'uncertain' || this.code === 'network' || this.status >= 500;
  }
}

export type ApplianceAuth =
  | { kind: 'bearer'; token: string }
  /** Browser cookie session; `cookie` reads the CSRF cookie. */
  | { kind: 'cookie'; cookie: () => string };

export interface EventEnvelope {
  id: string;
  tenantId: string;
  topic: string;
  kind: string;
  resourceId: string | null;
  revision: number;
  timestamp: number;
  payload: Record<string, unknown>;
}

export interface EventSocket {
  send(data: string): void;
  close(): void;
  onopen: ((event?: unknown) => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: ((event: { code: number }) => void) | null;
}

export interface ApplianceApiOptions {
  fetch: typeof fetch;
  auth: ApplianceAuth;
  baseUrl?: string;
  createKey?: () => string;
}

export function createApplianceApi(options: ApplianceApiOptions) {
  const base = options.baseUrl ?? '';
  const createKey = options.createKey ?? (() => globalThis.crypto.randomUUID());

  const authHeaders = (): Record<string, string> => {
    if (options.auth.kind === 'bearer') return { authorization: `Bearer ${options.auth.token}` };
    const csrf = csrfToken(options.auth.cookie());
    return csrf ? { 'x-csrf-token': csrf } : {};
  };

  async function call<Id extends OperationId>(
    id: Id,
    ...rest: Record<never, never> extends CallInput<Id>
      ? [input?: CallInput<Id>]
      : [input: CallInput<Id>]
  ): Promise<CallResult<Id>> {
    const operation = OPERATIONS[id];
    const input = (rest[0] ?? {}) as {
      params?: Record<string, string>;
      query?: Record<string, unknown>;
      body?: unknown;
      ifMatch?: string | number;
      idempotencyKey?: string;
      signal?: AbortSignal;
    };
    let path: string = operation.path.replace(/\{(\w+)\}/g, (_match, name: string) => {
      const value = input.params?.[name];
      if (!value) throw new Error(`Missing path parameter ${name}.`);
      return encodeURIComponent(value);
    });
    const query = new URLSearchParams(
      Object.entries(input.query ?? {}).flatMap(([name, value]) =>
        value === undefined || value === null ? [] : [[name, String(value)]],
      ),
    ).toString();
    if (query) path += `?${query}`;
    let response: Response;
    try {
      response = await options.fetch(`${base}${path}`, {
        method: operation.method,
        credentials: options.auth.kind === 'cookie' ? 'same-origin' : 'omit',
        signal: input.signal,
        headers: {
          ...authHeaders(),
          ...(input.body === undefined ? {} : { 'content-type': 'application/json' }),
          ...(input.ifMatch === undefined ? {} : { 'if-match': `"${input.ifMatch}"` }),
          ...(operation.idempotent
            ? { 'idempotency-key': input.idempotencyKey ?? createKey() }
            : {}),
        },
        ...(input.body === undefined ? {} : { body: JSON.stringify(input.body) }),
      });
    } catch (error) {
      if (input.signal?.aborted) throw error;
      throw new ApplianceApiError(0, 'network', 'The server could not be reached.');
    }
    const text = await response.text();
    let data: unknown;
    try {
      data = text ? (JSON.parse(text) as unknown) : undefined;
    } catch {
      data = undefined;
    }
    if (!response.ok) {
      const error = (data as { error?: Record<string, unknown> } | undefined)?.error;
      throw new ApplianceApiError(
        response.status,
        typeof error?.code === 'string' ? error.code : 'http_error',
        typeof error?.message === 'string' ? error.message : `Status ${response.status}`,
        response.headers.get('x-request-id'),
        error?.details as Record<string, unknown> | undefined,
      );
    }
    return {
      data: data as Operations[Id]['response'],
      status: response.status,
      revision: response.headers.get('etag')?.replace(/^"|"$/g, '') ?? null,
    };
  }

  /** Walks every page of a list operation. Unknown response fields are ignored. */
  async function* pages<Id extends OperationId>(id: Id, input: CallInput<Id>) {
    let cursor: string | null = null;
    do {
      const query = { ...(input.query as object | undefined), ...(cursor ? { cursor } : {}) };
      const result: CallResult<Id> = await (call as (i: Id, v: unknown) => Promise<CallResult<Id>>)(
        id,
        { ...input, query },
      );
      const page = result.data as { items: unknown[]; nextCursor: string | null };
      yield* page.items;
      cursor = page.nextCursor;
    } while (cursor);
  }

  /** Fails clearly when the server speaks another major version. */
  async function checkCompatibility() {
    const { data } = await call('getVersion');
    const major = (version: string) => Number(version.split('.')[0]);
    if (
      data.apiVersion !== API_VERSION ||
      major(CLIENT_VERSION) < major(data.clientVersions.minimum) ||
      major(CLIENT_VERSION) > major(data.clientVersions.maximum)
    )
      throw new ApplianceApiError(
        0,
        'incompatible_version',
        `Server API ${data.apiVersion} is not compatible with client ${CLIENT_VERSION}.`,
      );
    return data;
  }

  /** Polls an operation until it leaves the running state. */
  async function waitForOperation(
    tenantId: string,
    operationId: string,
    { intervalMs = 500, signal }: { intervalMs?: number; signal?: AbortSignal } = {},
  ) {
    for (;;) {
      signal?.throwIfAborted();
      const result = await call('getOperation', {
        params: { tenantId, id: operationId },
        signal,
      });
      const operation = result.data as { state: string };
      if (operation.state !== 'running') return operation;
      await new Promise((resolve) => setTimeout(resolve, intervalMs));
    }
  }

  /**
   * One tenant's event stream. `onResync` means events were missed: reload state. The
   * returned cursor resumes after a reconnect.
   */
  function events(input: {
    tenantId: string;
    topics: readonly string[];
    cursor?: string;
    createSocket: (
      path: string,
      protocols: string[],
      headers: Record<string, string>,
    ) => EventSocket;
    onEvent: (event: EventEnvelope) => void;
    onResync?: () => void;
    onClose?: (code: number) => void;
  }) {
    let cursor = input.cursor;
    const cookie = options.auth.kind === 'cookie' ? csrfToken(options.auth.cookie()) : undefined;
    const socket = input.createSocket(
      `${base}/api/v1/events?tenantId=${encodeURIComponent(input.tenantId)}`,
      ['mibbeacon.events.v1', ...(cookie ? [`mibbeacon.csrf.${cookie}`] : [])],
      options.auth.kind === 'bearer' ? authHeaders() : {},
    );
    socket.onopen = () =>
      socket.send(JSON.stringify({ type: 'subscribe', topics: input.topics, cursor }));
    socket.onmessage = (message) => {
      const value = JSON.parse(String(message.data)) as {
        type: string;
        cursor?: string;
        event?: EventEnvelope;
      };
      if (value.type === 'event' && value.event) {
        cursor = value.event.id;
        input.onEvent(value.event);
      } else if (value.type === 'resync_required') {
        cursor = value.cursor;
        input.onResync?.();
      } else if (value.type === 'subscribed') cursor ??= value.cursor;
    };
    socket.onclose = (event) => input.onClose?.(event.code);
    return { cursor: () => cursor, close: () => socket.close() };
  }

  return { call, pages, checkCompatibility, waitForOperation, events };
}

export type ApplianceApi = ReturnType<typeof createApplianceApi>;

export function csrfToken(cookie: string): string | undefined {
  return cookie
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith('mib_csrf='))
    ?.slice('mib_csrf='.length);
}
