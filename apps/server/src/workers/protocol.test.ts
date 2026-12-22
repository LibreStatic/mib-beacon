import { describe, expect, it } from 'vitest';
import {
  MAX_WORKER_MESSAGE_BYTES,
  WorkerProtocolError,
  WorkerProtocolState,
  decodeWorkerMessage,
  encodeWorkerMessage,
} from './protocol';

const tenantId = '00000000-0000-4000-8000-000000000001';
const base = { protocolVersion: 1 as const, tenantId, generation: 3 };
const bootstrap = {
  ...base,
  type: 'bootstrap' as const,
  challenge: 'challenge',
  keyEnvelope: 'v1:encrypted',
};

describe('tenant worker protocol', () => {
  it('round-trips validated messages and rejects malformed/versioned envelopes', () => {
    const request = {
      ...base,
      type: 'request' as const,
      requestId: 'request-1',
      method: 'mibs.list' as const,
      args: [],
    };
    expect(decodeWorkerMessage(encodeWorkerMessage(request))).toEqual(request);
    expect(() =>
      decodeWorkerMessage(JSON.stringify({ ...request, protocolVersion: 99 })),
    ).toThrowError(/version/i);
    expect(() =>
      decodeWorkerMessage(JSON.stringify({ ...request, tenantId: 'other' })),
    ).toThrowError(/tenant/i);
    expect(() =>
      decodeWorkerMessage(JSON.stringify({ ...request, method: 'engine.rawDispatch' })),
    ).toThrowError(/field|method/i);
    const hello = {
      ...base,
      type: 'hello' as const,
      challenge: 'challenge',
      workerPublicKey: 'public-key',
    };
    expect(decodeWorkerMessage(encodeWorkerMessage(hello))).toEqual(hello);
  });

  it('enforces size limits before parsing or dispatch', () => {
    const oversized = JSON.stringify({
      ...bootstrap,
      challenge: 'x'.repeat(MAX_WORKER_MESSAGE_BYTES),
    });
    expect(() => decodeWorkerMessage(oversized)).toThrowError(/size/i);
    expect(() =>
      encodeWorkerMessage({ ...bootstrap, challenge: 'x'.repeat(MAX_WORKER_MESSAGE_BYTES) }),
    ).toThrowError(/size/i);
  });

  it('requires bootstrap before requests and rejects duplicate IDs', () => {
    const state = new WorkerProtocolState(tenantId, 3);
    const request = {
      ...base,
      type: 'request' as const,
      requestId: 'request-1',
      method: 'mibs.list' as const,
      args: [],
    };
    expect(() => state.acceptInbound(request)).toThrowError(/authenticated/i);
    state.acceptInbound(bootstrap);
    state.acceptInbound(request);
    expect(() => state.acceptInbound(request)).toThrowError(/duplicate/i);
  });

  it('cancels only an authenticated in-flight request', () => {
    const state = new WorkerProtocolState(tenantId, 3);
    const request = {
      ...base,
      type: 'request' as const,
      requestId: 'request-1',
      method: 'mibs.list' as const,
      args: [],
    };
    state.acceptInbound(bootstrap);
    state.acceptInbound(request);
    state.acceptInbound({ ...base, type: 'cancel', requestId: request.requestId });
    expect(state.inFlightCount).toBe(1);
    expect(() =>
      state.acceptInbound({ ...base, type: 'cancel', requestId: 'missing' }),
    ).toThrowError(/stale/i);
    state.acceptOutbound({
      ...base,
      type: 'result',
      requestId: request.requestId,
      ok: false,
      error: { code: 'CANCELLED', message: 'cancelled' },
    });
  });

  it('rejects stale generations, unmatched results, and wrong tenants', () => {
    const state = new WorkerProtocolState(tenantId, 3);
    state.acceptInbound(bootstrap);
    const request = {
      ...base,
      type: 'request' as const,
      requestId: 'request-1',
      method: 'mibs.list' as const,
      args: [],
    };
    state.acceptInbound(request);
    expect(() =>
      state.acceptOutbound({ ...base, type: 'result', requestId: 'other', ok: true }),
    ).toThrowError(/stale/i);
    expect(() =>
      state.acceptOutbound({
        ...base,
        generation: 4,
        type: 'result',
        requestId: request.requestId,
        ok: true,
      }),
    ).toThrowError(/stale/i);
    expect(() =>
      state.acceptInbound({
        ...base,
        tenantId: '00000000-0000-4000-8000-000000000002',
        type: 'shutdown',
      }),
    ).toThrowError(/tenant/i);
    state.acceptOutbound({ ...base, type: 'result', requestId: request.requestId, ok: true });
    expect(state.inFlightCount).toBe(0);
  });

  it('drops events after unsubscribe and rejects duplicate subscriptions', () => {
    const state = new WorkerProtocolState(tenantId, 3);
    state.acceptInbound(bootstrap);
    const subscribe = {
      ...base,
      type: 'subscribe' as const,
      subscriptionId: 'sub-1',
      channel: 'engine' as const,
    };
    state.acceptInbound(subscribe);
    expect(() => state.acceptInbound(subscribe)).toThrowError(/duplicate/i);
    state.acceptOutbound({
      ...base,
      type: 'event',
      subscriptionId: 'sub-1',
      eventId: 'event-1',
      channel: 'engine',
      payload: { safe: true },
    });
    state.acceptInbound({ ...base, type: 'unsubscribe', subscriptionId: 'sub-1' });
    expect(() =>
      state.acceptOutbound({
        ...base,
        type: 'event',
        subscriptionId: 'sub-1',
        eventId: 'event-2',
        channel: 'engine',
        payload: {},
      }),
    ).toThrowError(/stale/i);
  });

  it('rejects invalid state transitions and malformed result errors', () => {
    const state = new WorkerProtocolState(tenantId, 3);
    expect(() => state.acceptOutbound({ ...base, type: 'ready' })).toThrowError(
      WorkerProtocolError,
    );
    expect(() =>
      state.acceptInbound({
        ...base,
        type: 'hello',
        challenge: 'challenge',
        workerPublicKey: 'public-key',
      }),
    ).toThrowError(/supervisor/i);
    state.acceptOutbound({
      ...base,
      type: 'hello',
      challenge: 'challenge',
      workerPublicKey: 'public-key',
    });
    expect(() =>
      decodeWorkerMessage(JSON.stringify({ ...base, type: 'result', requestId: 'x', ok: 'yes' })),
    ).toThrowError(/boolean/i);
  });
});
