import { describe, expect, it } from 'vitest';
import { nodeStorageFactory } from '@mibbeacon/transport/node';
import { runMigrations } from './migrate';
import { SwitchMapStore } from './switch-map-store';
import type { SwitchMapResult } from '../tools/switch-map/types';

const result: SwitchMapResult = {
  endpoints: [{ vlanId: 10, mac: '00:00:00:00:00:01', ipAddresses: ['192.0.2.1'], bridgePort: 1, ifIndex: 11, confidence: 'high', evidence: ['bridge-port', 'dot1q-fdb'] }],
  warnings: [],
  diagnostics: [],
};

describe('SwitchMapStore', () => {
  it('persists canonical payloads and retains only the newest snapshots per agent', () => {
    const db = nodeStorageFactory.open(':memory:');
    runMigrations(db);
    let time = 1_000;
    let id = 0;
    const store = new SwitchMapStore(db, () => time++, () => `snapshot-${++id}`);
    store.save({ agentId: 'agent-a', result, capturedAt: 10, retention: 2 });
    store.save({ agentId: 'agent-a', result: { ...result, endpoints: [] }, capturedAt: 20, retention: 2 });
    store.save({ agentId: 'agent-a', result, capturedAt: 30, retention: 2 });
    store.save({ agentId: 'agent-b', result, capturedAt: 40, retention: 2 });
    expect(store.list('agent-a').map(({ capturedAt }) => capturedAt)).toEqual([30, 20]);
    expect(store.list()).toHaveLength(3);
    const read = store.get(store.list('agent-a')[0]!.id);
    expect(read?.result).toEqual(result);
    expect(read?.payloadHash).toMatch(/^[0-9a-f]{64}$/);
    db.close();
  });

  it('survives reopening the database and rejects empty agent IDs', () => {
    const db = nodeStorageFactory.open(':memory:');
    runMigrations(db);
    const store = new SwitchMapStore(db, () => 1, () => 'stable');
    store.save({ agentId: 'agent-a', result });
    expect(() => store.save({ agentId: ' ', result })).toThrow(/agent ID/i);
    const reopened = new SwitchMapStore(db, () => 2, () => 'other');
    expect(reopened.get('stable')?.result.endpoints[0]?.mac).toBe('00:00:00:00:00:01');
    db.close();
  });
});
