import { nodeStorageFactory } from '@mibbeacon/transport/node';
import { describe, expect, it } from 'vitest';

import { runMigrations } from '../db/migrate';
import { createCommandEffect } from './effects';
import { AutomationScheduler } from './scheduler';
import { AutomationStore } from './store';

function setup() {
  const db = nodeStorageFactory.open(':memory:');
  runMigrations(db);
  const store = new AutomationStore(db);
  const add = (id: string, now = 1_000) =>
    store.enqueue({
      id,
      trigger: { kind: 'trap-rule', trapId: 't', ruleId: 'r' },
      actionId: 'a',
      actionKind: 'command',
      actionOrdinal: 0,
      snapshot: {},
      now,
    });
  return { store, add };
}

describe('runs whose outcome never arrives', () => {
  it('frees the slots of executors that never settle', async () => {
    const { store, add } = setup();
    let hang = true;
    const scheduler = new AutomationScheduler(
      store,
      {
        execute: () =>
          hang ? new Promise<never>(() => {}) : Promise.resolve({ state: 'succeeded' as const }),
      },
      { owner: 'x', maxExecutionMs: 30 },
    );
    scheduler.start();
    for (let index = 0; index < 4; index += 1) add(`hung-${index}`);
    await scheduler.tick();
    hang = false;
    add('later');
    expect(await scheduler.tick()).toBe(1);
    expect(store.get('hung-0')).toMatchObject({
      state: 'uncertain',
      errorCode: 'EXECUTION_TIMEOUT',
    });
    expect(store.get('later')?.state).toBe('succeeded');
  });

  it('records a command stopped by its time limit as uncertain, not as succeeded', async () => {
    const run = createCommandEffect({
      commands: { run: async () => ({ exitCode: 0, timedOut: true }) },
      host: 'desktop-embedded',
      workspace: '/tmp',
      settings: () => ({ commandActionsEnabled: true, shellActionsEnabled: true }) as never,
      profile: () => ({
        id: 'p',
        kind: 'command-template',
        name: 'p',
        config: { executable: '/bin/true' },
        enabled: true,
        createdAt: 0,
        updatedAt: 0,
      }),
    });
    await expect(run('command', { templateId: 'p' })).rejects.toThrow(/outcome is unknown/);
  });

  it('records a cancelled running action as uncertain', () => {
    const { store, add } = setup();
    add('running');
    add('waiting');
    store.leaseDue('x', 1_000, 1_000);
    expect(store.cancel('running')).toMatchObject({
      state: 'uncertain',
      errorCode: 'CANCELLED_WHILE_RUNNING',
    });
    expect(store.cancel('waiting').state).toBe('cancelled');
    expect(() => store.cancel('waiting')).toThrow();
  });
});
