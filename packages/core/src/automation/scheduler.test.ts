import { describe, expect, it } from 'vitest';
import { createNodeTransport } from '@mibbeacon/transport/node';
import { runMigrations } from '../db/migrate';
import { AutomationStore } from './store';
import { AutomationScheduler } from './scheduler';

describe('AutomationScheduler', () => {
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
});
