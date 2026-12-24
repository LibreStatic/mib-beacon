import { describe, expect, it } from 'vitest';
import { createNodeTransport } from '@mibbeacon/transport/node';
import { runMigrations } from '../db/migrate';
import { AutomationStore } from './store';
import { AutomationScheduler } from './scheduler';

describe('AutomationScheduler', () => {
  it('does not accept work before start and reconciles expired leases on restart', async () => {
    const db = createNodeTransport({ host: 'cli-local' }).storage.open(':memory:');
    runMigrations(db);
    const store = new AutomationStore(db, () => 2_001);
    store.enqueue({
      id: 'run-expired',
      trigger: { kind: 'watch-transition', watchId: 'watch-1', transition: 'entered' },
      actionId: 'a-1',
      actionKind: 'notify',
      actionOrdinal: 0,
      snapshot: {},
      now: 1_000,
    });
    expect(store.leaseDue('old-worker', 1_000, 1_000, 1)).toHaveLength(1);
    const scheduler = new AutomationScheduler(
      store,
      { execute: async () => ({ state: 'succeeded' }) },
      { owner: 'worker-a', now: () => 2_001 },
    );

    await expect(scheduler.tick()).resolves.toBe(0);
    scheduler.start();
    expect(store.get('run-expired')).toMatchObject({
      state: 'uncertain',
      errorCode: 'LEASE_EXPIRED',
    });
    await expect(scheduler.tick()).resolves.toBe(0);
    await scheduler.stop();
    db.close();
  });

  it('holds queued runs while paused and starts them after resume', async () => {
    const db = createNodeTransport({ host: 'cli-local' }).storage.open(':memory:');
    runMigrations(db);
    const store = new AutomationStore(db, () => 2_000);
    store.enqueue({
      id: 'run-held',
      trigger: { kind: 'watch-transition', watchId: 'watch-1', transition: 'entered' },
      actionId: 'a-1',
      actionKind: 'notify',
      actionOrdinal: 0,
      snapshot: {},
      now: 1_000,
    });
    let paused = true;
    const scheduler = new AutomationScheduler(
      store,
      { execute: async () => ({ state: 'succeeded' }) },
      { owner: 'worker-a', now: () => 2_000, isPaused: () => paused },
    );
    scheduler.start();
    await expect(scheduler.tick()).resolves.toBe(0);
    expect(store.get('run-held')).toMatchObject({ state: 'queued' });
    paused = false;
    await expect(scheduler.tick()).resolves.toBe(1);
    expect(store.get('run-held')).toMatchObject({ state: 'succeeded' });
    await scheduler.stop();
    db.close();
  });

  it('executes only leased due runs within the configured concurrency', async () => {
    const db = createNodeTransport({ host: 'cli-local' }).storage.open(':memory:');
    runMigrations(db);
    const store = new AutomationStore(db, () => 1_000);
    store.enqueue({
      id: 'run-1',
      trigger: { kind: 'watch-transition', watchId: 'watch-1', transition: 'entered' },
      actionId: 'a-1',
      actionKind: 'notify',
      actionOrdinal: 0,
      snapshot: {},
    });
    const seen: string[] = [];
    const scheduler = new AutomationScheduler(
      store,
      { execute: async (run) => { seen.push(run.id); return { state: 'succeeded' }; } },
      { owner: 'worker-a', concurrency: 1, now: () => 1_000 },
    );
    scheduler.start();
    await expect(scheduler.tick()).resolves.toBe(1);
    expect(seen).toEqual(['run-1']);
    expect(store.get('run-1')?.state).toBe('succeeded');
    await scheduler.stop();
    db.close();
  });

  it('classifies executor exceptions as uncertain rather than silently retrying', async () => {
    const db = createNodeTransport({ host: 'cli-local' }).storage.open(':memory:');
    runMigrations(db);
    const store = new AutomationStore(db, () => 1_000);
    store.enqueue({
      id: 'run-1',
      trigger: { kind: 'trap-rule', trapId: 'trap-1', ruleId: 'rule-1' },
      actionId: 'a-1',
      actionKind: 'email',
      actionOrdinal: 0,
      snapshot: {},
    });
    const scheduler = new AutomationScheduler(
      store,
      { execute: async () => { throw new Error('connection lost'); } },
      { owner: 'worker-a', now: () => 1_000 },
    );
    scheduler.start();
    await scheduler.tick();
    expect(store.get('run-1')).toMatchObject({ state: 'uncertain', errorCode: 'EXECUTOR_UNKNOWN' });
    await scheduler.stop();
    db.close();
  });

  it('bounds shutdown, reconciles owned leases, and rejects a stale completion', async () => {
    const db = createNodeTransport({ host: 'cli-local' }).storage.open(':memory:');
    runMigrations(db);
    const store = new AutomationStore(db, () => 1_000);
    store.enqueue({
      id: 'run-hung',
      trigger: { kind: 'trap-rule', trapId: 'trap-1', ruleId: 'rule-1' },
      actionId: 'a-1',
      actionKind: 'notify',
      actionOrdinal: 0,
      snapshot: {},
    });
    let release!: () => void;
    let started!: () => void;
    const executionStarted = new Promise<void>((resolve) => { started = resolve; });
    const execution = new Promise<void>((resolve) => { release = resolve; });
    const scheduler = new AutomationScheduler(
      store,
      {
        execute: async () => {
          started();
          await execution;
          return { state: 'succeeded' };
        },
      },
      { owner: 'worker-a', now: () => 1_000, shutdownGraceMs: 0 },
    );
    scheduler.start();
    const tick = scheduler.tick();
    await executionStarted;
    await scheduler.stop();
    expect(store.get('run-hung')).toMatchObject({
      state: 'uncertain',
      errorCode: 'SCHEDULER_STOPPED',
    });

    release();
    await tick;
    expect(store.get('run-hung')?.state).toBe('uncertain');
    db.close();
  });
});
