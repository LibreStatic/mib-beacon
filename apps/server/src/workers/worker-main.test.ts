import { describe, expect, it } from 'vitest';

import {
  TENANT_WORKER_KEY_BYTES,
  TenantWorkerRuntime,
  type TenantWorkerEngine,
} from './worker-main';
import type { WorkerBootstrapMessage, WorkerMessage } from './protocol';

const tenantId = '00000000-0000-4000-8000-000000000001';
const key = Buffer.alloc(TENANT_WORKER_KEY_BYTES, 7);

function bootstrap(): WorkerBootstrapMessage {
  return {
    protocolVersion: 1,
    type: 'bootstrap',
    tenantId,
    generation: 1,
    challenge: 'challenge',
    keyEnvelope: 'encrypted-envelope',
  };
}

class FakeEngine implements TenantWorkerEngine {
  readonly calls: string[] = [];
  closed = false;
  seenKey?: Uint8Array;
  async dispatch(method: 'health.get' | 'mibs.list' | 'mibs.search' | 'resolver.resolve' | 'automation.run' | 'tools.run', args: readonly unknown[], signal: AbortSignal): Promise<unknown> {
    this.calls.push(`${method}:${args.length}`);
    if (signal.aborted) return 'cancelled';
    return { method, args };
  }
  async close(): Promise<void> { this.closed = true; }
}

async function createRuntime(engine = new FakeEngine(), emitted: WorkerMessage[] = []) {
  const runtime = new TenantWorkerRuntime({
    tenantId,
    generation: 1,
    authenticateBootstrap: (message) => {
      if (message.keyEnvelope !== 'encrypted-envelope') throw new Error('bad envelope');
      return Buffer.from(key);
    },
    createEngine: ({ tenantKey }) => {
      engine.seenKey = tenantKey;
      return engine;
    },
    emit: (message) => emitted.push(message),
  });
  return { runtime, engine, emitted };
}

describe('tenant worker runtime', () => {
  it('rejects requests before authenticated bootstrap and does not create an engine', async () => {
    let created = false;
    const runtime = new TenantWorkerRuntime({
      tenantId,
      generation: 1,
      authenticateBootstrap: () => Buffer.from(key),
      createEngine: () => { created = true; return new FakeEngine(); },
    });
    await expect(runtime.receive({
      protocolVersion: 1,
      type: 'request',
      tenantId,
      generation: 1,
      requestId: 'req-1',
      method: 'health.get',
      args: [],
    })).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
    expect(created).toBe(false);
  });

  it('creates the engine only after bootstrap and does not put raw key material in frames', async () => {
    const emitted: WorkerMessage[] = [];
    const { runtime, engine } = await createRuntime(undefined, emitted);
    const ready = await runtime.receive(bootstrap());
    expect(ready[0]).toMatchObject({ type: 'ready', tenantId, generation: 1 });
    expect(runtime.state).toBe('ready');
    expect(engine.seenKey).toBeDefined();
    const serialized = JSON.stringify(ready);
    expect(serialized).not.toContain(key.toString('hex'));
    expect(engine.seenKey!.every((value) => value === 0)).toBe(true);
  });

  it('dispatches authenticated requests through the injected engine', async () => {
    const { runtime, engine } = await createRuntime();
    await runtime.receive(bootstrap());
    const result = await runtime.receive({
      protocolVersion: 1,
      type: 'request',
      tenantId,
      generation: 1,
      requestId: 'req-1',
      method: 'mibs.search',
      args: ['if', 10],
    });
    expect(result[0]).toMatchObject({ type: 'result', ok: true, result: { method: 'mibs.search', args: ['if', 10] } });
    expect(engine.calls).toEqual(['mibs.search:2']);
  });

  it('drains requests, checkpoints, and closes the engine without accepting new work', async () => {
    const { runtime, engine } = await createRuntime();
    let checkpointed = false;
    await runtime.receive(bootstrap());
    const result = await runtime.receive({
      protocolVersion: 1,
      type: 'drain',
      tenantId,
      generation: 1,
      deadlineAt: Date.now() + 500,
    });
    checkpointed = engine.closed;
    expect(result[0]).toMatchObject({ type: 'health', state: 'draining' });
    expect(runtime.state).toBe('stopped');
    expect(checkpointed).toBe(true);
    const afterDrain = await runtime.receive({
      protocolVersion: 1,
      type: 'request',
      tenantId,
      generation: 1,
      requestId: 'req-after-drain',
      method: 'health.get',
      args: [],
    });
    expect(afterDrain[0]).toMatchObject({ type: 'result', ok: false, error: { code: 'WORKER_NOT_READY' } });
  });

  it('redacts fatal details and supports shutdown', async () => {
    const emitted: WorkerMessage[] = [];
    const { runtime } = await createRuntime(undefined, emitted);
    await runtime.receive(bootstrap());
    const fatal = runtime.fatalMessage('bad secret', new Error('password=super-secret')); 
    expect(fatal.message).not.toContain('super-secret');
    expect(fatal.code).toBe('bad_secret');
    expect(emitted).toContainEqual(fatal);

    const second = await createRuntime();
    await second.runtime.receive(bootstrap());
    await second.runtime.receive({ protocolVersion: 1, type: 'shutdown', tenantId, generation: 1, reason: 'test' });
    expect(second.engine.closed).toBe(true);
  });
});
