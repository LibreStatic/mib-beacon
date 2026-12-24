import { describe, expect, it } from 'vitest';
import { nodeStorageFactory } from '@mibbeacon/transport/node';
import { runMigrations } from './db/migrate';
import {
  classifyResolverHealth, mergeResolverHealth, ResolverHealthStore,
  type ResolverSourceHealthRecord,
} from './resolver-health';

describe('resolver health classification', () => {
  it.each([
    [{ stage: 'configuration', error: 'bad config' }, 'degraded', 'configuration'],
    [{ stage: 'dns/connect', error: 'offline' }, 'failed', 'connect'],
    [{ stage: 'TLS/host-key', error: 'fingerprint mismatch' }, 'failed', 'tls-host-key'],
    [{ stage: 'authentication', error: 'token=secret' }, 'failed', 'authentication'],
    [{ stage: 'index/list', error: 'missing index' }, 'failed', 'index-list'],
    [{ stage: 'not-found', error: 'probe module missing' }, 'degraded', 'index-list'],
    [{ stage: 'validation', error: 'bad document' }, 'degraded', 'validation'],
    [{ httpStatus: 429, error: 'slow down' }, 'degraded', 'rate-limit'],
    [{ timedOut: true, error: 'timeout' }, 'failed', 'timeout'],
    [{ cancelled: true }, 'uncertain', 'cancellation'],
    [{ disconnected: true }, 'uncertain', 'unknown-after-disconnect'],
  ] as const)('classifies %j', (input, state, stage) => {
    expect(classifyResolverHealth(input)).toMatchObject({ state, stage });
  });

  it('classifies successful validation as healthy and bounds/redacts errors', () => {
    expect(classifyResolverHealth({ ok: true, stage: 'validation' })).toMatchObject({ state: 'healthy' });
    const result = classifyResolverHealth({ stage: 'auth', error: 'token=super-secret' });
    expect(result.errorMessage).not.toContain('super-secret');
    expect(result.errorMessage!.length).toBeLessThanOrEqual(500);
  });
});

describe('resolver health persistence', () => {
  const record = (overrides: Partial<ResolverSourceHealthRecord>): ResolverSourceHealthRecord => ({
    runId: 'run-1', sourceId: 'source-1', state: 'healthy', stage: 'validation',
    checkedAt: 100, responseMetadata: { status: 200 }, revision: 1, ...overrides,
  });

  it('preserves the last confirmed result while a newer run is queued or uncertain', () => {
    expect(mergeResolverHealth('source-1', [
      record({ runId: 'run-2', state: 'uncertain', revision: 2 }),
      record({ runId: 'run-1' }),
    ])).toMatchObject({ confirmed: { state: 'healthy' }, current: { state: 'uncertain' } });
  });

  it('stores bounded redacted metadata and returns the merged view', () => {
    const db = nodeStorageFactory.open(':memory:');
    runMigrations(db);
    const store = new ResolverHealthStore(db);
    store.save(record({ responseMetadata: { endpoint: 'https://user:pass@example.test' } }));
    store.save(record({ runId: 'run-2', state: 'queued', stage: 'configuration', revision: 2 }));
    const view = store.view('source-1');
    expect(view.confirmed?.state).toBe('healthy');
    expect(view.current?.state).toBe('queued');
    expect(JSON.stringify(view.confirmed?.responseMetadata)).not.toContain('user:pass');
    db.close();
  });

  it('bounds persisted metadata and redacts persisted error text', () => {
    const db = nodeStorageFactory.open(':memory:');
    runMigrations(db);
    const store = new ResolverHealthStore(db);
    store.save(record({
      responseMetadata: { detail: 'x'.repeat(10_000) },
      errorMessage: 'password=do-not-store ' + 'y'.repeat(900),
    }));
    const saved = store.view('source-1').current!;
    expect(JSON.stringify(saved.responseMetadata).length).toBeLessThanOrEqual(4_096);
    expect(saved.errorMessage).not.toContain('do-not-store');
    expect(saved.errorMessage!.length).toBeLessThanOrEqual(500);
    db.close();
  });
});
