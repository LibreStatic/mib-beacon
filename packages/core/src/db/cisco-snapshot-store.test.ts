import { describe, expect, it } from 'vitest';
import { nodeStorageFactory } from '@mibbeacon/transport/node';
import { runMigrations } from './migrate';
import { CiscoSnapshotStore } from './cisco-snapshot-store';
import type { CiscoSnapshotCollected } from '../tools/cisco-snapshot/collectors';
const snapshot = (n: number): CiscoSnapshotCollected => ({ collectedAt: n, detection: { vendor: 'cisco', family: 'ios', isCiscoEnterprise: true, standardsOnly: false, diagnostics: [] }, sections: [{ section: 'identity', state: 'supported', values: [{ oid: '1.3', value: 'Cisco', typeName: 'OctetString', sourceOid: '1.3' }], sources: ['1.3'], diagnostics: [], collectedAt: n, truncated: false }] });
describe('CiscoSnapshotStore', () => { it('hashes canonically, round-trips and retains per agent', () => { const db = nodeStorageFactory.open(':memory:'); runMigrations(db); let id = 0; const store = new CiscoSnapshotStore(db, () => 100, () => `s-${++id}`); store.save({ agentId: 'a', snapshot: snapshot(1), retention: 2 }); store.save({ agentId: 'a', snapshot: snapshot(2), retention: 2 }); store.save({ agentId: 'a', snapshot: snapshot(3), retention: 2 }); expect(store.list('a')).toHaveLength(2); expect(store.get(store.list('a')[0]!.id)?.snapshot).toEqual(snapshot(3)); expect(store.list('a')[0]!.payloadHash).toMatch(/^[0-9a-f]{64}$/); db.close(); }); });
