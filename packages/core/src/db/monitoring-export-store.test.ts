import { unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { createNodeTransport } from '@mibbeacon/transport/node';
import { runMigrations } from './migrate';
import { MonitoringExportStore } from './monitoring-export-store';
import type { MonitoringExportDraft } from '../exports/monitoring-model';

function draft(overrides: Partial<MonitoringExportDraft> = {}): MonitoringExportDraft {
  return {
    name: 'Interface metrics',
    format: 'prometheus',
    version: '0.30.1',
    selectedNodes: [
      {
        node: {
          oid: '1.3.6.1.2.1.2.2.1.10',
          name: 'ifInOctets',
          kind: 'column',
          access: 'read-only',
          hasChildren: false,
          childCount: 0,
          indexes: ['ifIndex'],
        },
        walk: true,
      },
    ],
    ...overrides,
  };
}

function store() {
  const transport = createNodeTransport({
    host: 'cli-local',
    dataDir: `/tmp/mibbeacon-export-${Date.now()}`,
  });
  const db = transport.storage.open(':memory:');
  runMigrations(db);
  return {
    db,
    transport,
    instance: new MonitoringExportStore(db, transport, () => 1_700_000_000_000),
  };
}

describe('monitoring export store', () => {
  it('persists revisions, enforces optimistic concurrency, and renders a local archive', async () => {
    const { db, transport, instance } = store();
    const first = instance.save({ draft: draft() });
    expect(first.revision).toBe(1);
    expect(instance.list()).toHaveLength(1);
    const second = instance.save({
      id: first.id,
      expectedRevision: 1,
      draft: draft({ name: 'Updated metrics' }),
    });
    expect(second.revision).toBe(2);
    expect(() => instance.save({ id: first.id, expectedRevision: 1, draft: draft() })).toThrow(
      /revision/i,
    );

    const artifact = await instance.render({
      id: second.id,
      revision: second.revision,
      acknowledgeWarnings: true,
    });
    const archive = unzipSync(
      await transport.files.readBytes(
        transport.files.join(transport.files.dataDir(), 'monitoring-exports', artifact.fileName),
      ),
    );
    const names = Object.keys(archive);
    expect(names.some((name) => name.endsWith('/generator.yml'))).toBe(true);
    expect(
      new TextDecoder().decode(archive[names.find((name) => name.endsWith('/generator.yml'))!]),
    ).not.toMatch(/private|public/);
    expect(instance.readChunk(artifact.id, 0, artifact.byteLength).done).toBe(true);
    await instance.dispose(artifact.id);
    expect(() => instance.readChunk(artifact.id, 0)).toThrow(/expired/i);
    db.close();
  });

  it('requires warning acknowledgement and rejects deployment-sensitive draft values', async () => {
    const { db, instance } = store();
    const warning = instance.save({
      draft: draft({
        selectedNodes: [{ node: { ...draft().selectedNodes[0].node, description: undefined } }],
      }),
    });
    await expect(
      instance.render({ id: warning.id, revision: warning.revision, acknowledgeWarnings: false }),
    ).rejects.toThrow(/acknowledgement/i);
    expect(() =>
      instance.save({ draft: draft({ labels: { environment: 'community=real-secret' } }) }),
    ).toThrow(/sensitive/i);
    db.close();
  });

  it.each(['fe80::1', '2001:db8::7', 'core1.corp.example.com', '10.1.2.3', 'aa:bb:cc:dd:ee:ff'])(
    'rejects the network target %s in user-entered values',
    (target) => {
      const { db, instance } = store();
      expect(() => instance.save({ draft: draft({ labels: { site: target } }) })).toThrow(
        /sensitive/i,
      );
      db.close();
    },
  );

  it('previews an unsaved draft without persisting or writing anything', () => {
    const { db, instance } = store();
    const preview = instance.preview(draft());
    expect(preview.files.map(({ name }) => name)).toEqual(['generator.yml', 'README.md']);
    expect(preview.files[0]!.content).toContain('walk:');
    expect(instance.list()).toEqual([]);
    db.close();
  });

  it('does not classify numeric OIDs in imported node warnings as IPv4 targets', () => {
    const { db, instance } = store();
    expect(() =>
      instance.save({
        draft: draft({
          selectedNodes: [
            {
              node: {
                ...draft().selectedNodes[0].node,
                warnings: ['Duplicate OID 1.3.6.1.2.1.1.3 is defined by two base MIBs.'],
              },
            },
          ],
        }),
      }),
    ).not.toThrow();
    db.close();
  });
});
