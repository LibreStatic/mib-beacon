import { describe, expect, it } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createNodeTransport } from '@mibbeacon/transport/node';
import { createEngine } from '../engine';
import { expandMonitoringNode, resolveMonitoringNode } from './resolve-node';
import { buildMonitoringExportModel } from './monitoring-model';

describe('monitoring export node resolution with the bundled MIBs', () => {
  it('resolves scalar instances, column indexes and table columns', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'mibbeacon-resolve-'));
    const engine = createEngine(createNodeTransport({ host: 'cli-local', dataDir: directory }), {
      dbPath: ':memory:',
    });
    try {
      const uptime = await resolveMonitoringNode(engine.mibs, '1.3.6.1.2.1.1.3.0');
      expect(uptime).toMatchObject({ name: 'sysUpTime', kind: 'scalar' });
      const status = await resolveMonitoringNode(engine.mibs, 'ifOperStatus');
      expect(status?.indexes).toEqual(['ifIndex']);
      const table = await expandMonitoringNode(
        engine.mibs,
        (await resolveMonitoringNode(engine.mibs, 'ifTable'))!,
      );
      expect(table.map(({ name }) => name)).toContain('ifInOctets');
      const { model, validation } = buildMonitoringExportModel({
        name: 'if',
        format: 'zabbix',
        version: '7.4',
        selectedNodes: [{ node: uptime! }, ...table.map((node) => ({ node }))],
      });
      expect(validation.errors).toEqual([]);
      expect(model!.nodes[0]!.oid).toBe('1.3.6.1.2.1.1.3.0');
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});
