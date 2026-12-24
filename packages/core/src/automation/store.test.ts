import { describe, expect, it } from 'vitest';
import { createNodeTransport } from '@mibbeacon/transport/node';
import { runMigrations } from '../db/migrate';
import { AutomationStateConflictError } from './types';
import { AutomationStore } from './store';

function makeStore(now = 1_000) {
  const db = createNodeTransport({ host: 'cli-local' }).storage.open(':memory:');
  runMigrations(db);
  let clock = now;
  return {
    db,
    store: new AutomationStore(db, () => clock),
    setNow: (value: number) => (clock = value),
  };
}

const input = {
  trigger: { kind: 'trap-rule' as const, trapId: 'trap-1', ruleId: 'rule-1' },
  actionId: 'action-1',
  actionKind: 'email',
  actionOrdinal: 0,
  snapshot: { subject: 'down', password: 'not-for-audit' },
};

describe('AutomationStore', () => {
  it('persists profile config without exposing secret references', async () => {
    const { db, store } = makeStore();
    const transport = createNodeTransport({ host: 'cli-local' });
    const profile = await store.saveProfile(
      {
        kind: 'sound',
        name: 'Operator chime',
        config: { soundId: 'chime', secret: 'not-persisted' },
      },
      transport.secrets,
    );
    expect(profile).toMatchObject({ kind: 'sound', name: 'Operator chime', enabled: true });
    expect(profile).not.toHaveProperty('secretRef');
    expect(profile.config).toEqual({ soundId: 'chime', secret: '[REDACTED]' });
    expect(store.listProfiles()).toEqual([profile]);
    db.close();
  });

  it('uses encrypted write-only secrets and rejects stale profile updates', async () => {
    const { db, store } = makeStore();
    const transport = createNodeTransport({ host: 'cli-local' });
    await expect(
      store.saveProfile(
        {
          kind: 'smtp',
          name: 'Mail',
          config: { host: 'smtp.example', port: 587, username: 'mib' },
          secret: 'pw',
        },
        transport.secrets,
      ),
    ).rejects.toThrow('Encrypted secret storage');
    const first = await store.saveProfile(
      { kind: 'sound', name: 'Sound', config: { soundId: 'chime' } },
      transport.secrets,
    );
    await expect(
      store.saveProfile(
        {
          id: first.id,
          kind: 'sound',
          name: 'Changed',
          config: { soundId: 'bell' },
          expectedUpdatedAt: first.updatedAt - 1,
        },
        transport.secrets,
      ),
    ).rejects.toThrow('profile changed');
    db.close();
  });

  it('enqueues immutable snapshots and leases due work in FIFO order', () => {
    const { db, store } = makeStore();
    store.enqueue({ ...input, id: 'run-2', actionOrdinal: 2 });
    store.enqueue({ ...input, id: 'run-1', actionOrdinal: 1 });
    expect(store.listDue(1_000, 10).map(({ id }) => id)).toEqual(['run-1', 'run-2']);
    const leased = store.leaseDue('worker-a', 5_000, 1_000, 1);
    expect(leased).toHaveLength(1);
    expect(leased[0]).toMatchObject({
      id: 'run-1',
      state: 'running',
      attempt: 1,
      leaseOwner: 'worker-a',
    });
    expect(store.listDue(1_000, 10)).toHaveLength(1);
    db.close();
  });

  it('marks an expired lease uncertain and preserves the transition audit', () => {
    const { db, store } = makeStore();
    store.enqueue({ ...input, id: 'run-1' });
    store.leaseDue('worker-a', 10, 1_000);
    expect(store.expireLeases(1_011)).toBe(1);
    expect(store.get('run-1')).toMatchObject({ state: 'uncertain', errorCode: 'LEASE_EXPIRED' });
    expect(store.events('run-1').map(({ toState }) => toState)).toEqual([
      'queued',
      'running',
      'uncertain',
    ]);
    db.close();
  });

  it('uses compare-and-set transitions and rejects stale or illegal changes', () => {
    const { db, store } = makeStore();
    store.enqueue({ ...input, id: 'run-1' });
    expect(() => store.transition('run-1', 'running', 'succeeded')).toThrow(
      AutomationStateConflictError,
    );
    const running = store.leaseDue('worker-a', 1_000, 1_000)[0]!;
    store.transition(running.id, 'running', 'succeeded', { outputSummary: { ok: true } });
    expect(() => store.transition(running.id, 'running', 'failed')).toThrow(
      AutomationStateConflictError,
    );
    db.close();
  });

  it('links manual retries and redacts sensitive audit fields', () => {
    const { db, store } = makeStore();
    store.enqueue({ ...input, id: 'run-1' });
    store.leaseDue('worker-a', 1_000, 1_000);
    store.transition('run-1', 'running', 'failed', {
      errorCode: 'SMTP_AUTH',
      errorMessage: 'rejected',
      now: 1_001,
    });
    const retry = store.retry('run-1', 1_002);
    expect(retry).toMatchObject({ state: 'queued', retryOfRunId: 'run-1' });
    const audit = store.auditExport('run-1');
    expect(audit).toContain('[REDACTED]');
    expect(audit).not.toContain('not-for-audit');
    db.close();
  });

  it('cancels queued work and prunes only terminal runs', () => {
    const { db, store } = makeStore();
    store.enqueue({ ...input, id: 'queued' });
    expect(store.cancel('queued').state).toBe('cancelled');
    expect(store.prune(2_000)).toBe(1);
    // The audit events of a pruned run go with it.
    expect(store.events('queued')).toHaveLength(0);
    db.close();
  });
});
