import { describe, it, expect } from 'vitest';
import { nodeStorageFactory } from '@mibbeacon/transport/node';
import { runMigrations, getSetting, setSetting, MIGRATIONS } from './migrate';

describe('runMigrations', () => {
  it('applies the initial migration and is idempotent', () => {
    const db = nodeStorageFactory.open(':memory:');
    expect(runMigrations(db)).toBe(MIGRATIONS.length);
    // second run applies nothing
    expect(runMigrations(db)).toBe(0);
    const tables = db.all<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name",
    );
    const names = tables.map((t) => t.name);
    expect(names).toContain('schema_migrations');
    expect(names).toContain('settings');
    expect(names).toEqual(
      expect.arrayContaining([
        'resolver_sources',
        'resolver_cache',
        'resolver_source_indexes',
        'resolver_lookup_cache',
        'resolver_history',
        'resolver_cooldowns',
        'traps',
        'trap_v3_users',
        'trap_saved_filters',
        'trap_send_presets',
        'trap_rules',
        'resolver_source_stats',
        'poll_series',
        'poll_samples',
        'poll_watches',
        'poll_charts',
        'poll_pattern_sessions',
        'poll_pattern_events',
        'automation_profiles',
        'automation_runs',
        'automation_events',
        'monitoring_exports',
        'mib_workspace_documents',
        'mib_workspace_revisions',
        'resolver_source_health',
        'mib_pack_publishers',
        'mib_pack_manifest_snapshots',
        'mib_pack_consents',
        'mib_pack_versions',
        'mib_pack_files',
        'mib_pack_installed',
        'switch_map_snapshots',
        'cisco_snapshot_snapshots',
      ]),
    );
    db.close();
  });

  it('keeps watches and allows several per series after migration 21', () => {
    const db = nodeStorageFactory.open(':memory:');
    runMigrations(db, MIGRATIONS.filter(({ id }) => id <= 20));
    db.run(
      `INSERT INTO poll_series (id,name,agent_id,oid,interval_ms,mode,counter_bits,retention,paused,error_count,next_due_at,created_at,updated_at)
       VALUES ('s','s','a','1.3',1000,'raw',64,10,0,0,0,1,1)`,
    );
    const insert = (id: string) =>
      db.run(
        `INSERT INTO poll_watches(id,series_id,name,breaching,created_at,updated_at) VALUES(?,'s',?,1,1,1)`,
        [id, id],
      );
    insert('low');
    runMigrations(db);
    insert('high');
    expect(db.all<{ id: string; breaching: number }>('SELECT id,breaching FROM poll_watches ORDER BY id'))
      .toEqual([{ id: 'high', breaching: 1 }, { id: 'low', breaching: 1 }]);
    db.close();
  });

  it('adds resolver source health records as migration 17', () => {
    const db = nodeStorageFactory.open(':memory:');
    expect(runMigrations(db, MIGRATIONS.filter(({ id }) => id <= 16))).toBe(16);
    expect(runMigrations(db)).toBe(MIGRATIONS.length - 16);
    expect(db.all<{ name: string }>('PRAGMA table_info(resolver_source_health)').map(({ name }) => name))
      .toEqual(expect.arrayContaining(['source_id', 'run_id', 'state', 'stage', 'latency_ms', 'checked_at', 'next_due_at', 'response_metadata_json', 'error_message', 'revision']));
    db.close();
  });

  it('migrates legacy trap actions transactionally and retains generated IDs', () => {
    const db = nodeStorageFactory.open(':memory:');
    expect(
      runMigrations(
        db,
        MIGRATIONS.filter(({ id }) => id < 13),
      ),
    ).toBe(12);
    db.run(
      `INSERT INTO trap_rules (id, name, enabled, priority, condition_json, actions_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        'legacy-rule',
        'Legacy',
        1,
        1,
        '{}',
        JSON.stringify({ notify: true, exec: { command: 'unsafe' } }),
        1,
        1,
      ],
    );
    expect(runMigrations(db)).toBe(MIGRATIONS.length - 12);
    const readActions = () =>
      JSON.parse(
        db.get<{ actions_json: string }>('SELECT actions_json FROM trap_rules WHERE id = ?', [
          'legacy-rule',
        ])!.actions_json,
      ) as { version?: number; actions?: Array<{ id: string; enabled?: boolean }> };
    const actions = readActions();
    expect(actions.version).toBe(2);
    expect(actions.actions).toHaveLength(2);
    expect(actions.actions?.[1]?.enabled).toBe(false);
    const ids = actions.actions?.map(({ id }) => id);
    expect(runMigrations(db)).toBe(0);
    expect(readActions().actions?.map(({ id }) => id)).toEqual(ids);
    db.close();
  });

  it('adds the workspace document and revision schema as migration 16', () => {
    const db = nodeStorageFactory.open(':memory:');
    expect(
      runMigrations(
        db,
        MIGRATIONS.filter(({ id }) => id <= 15),
      ),
    ).toBe(15);
    expect(runMigrations(db)).toBe(MIGRATIONS.length - 15);
    expect(runMigrations(db)).toBe(0);

    const documentColumns = db.all<{ name: string }>('PRAGMA table_info(mib_workspace_documents)');
    expect(documentColumns.map(({ name }) => name)).toEqual(
      expect.arrayContaining([
        'module_name',
        'source',
        'base_module_hash',
        'confirmed_revision',
        'draft_revision',
        'dirty',
        'created_at',
        'updated_at',
      ]),
    );
    const revisionColumns = db.all<{ name: string }>('PRAGMA table_info(mib_workspace_revisions)');
    expect(revisionColumns.map(({ name }) => name)).toEqual(
      expect.arrayContaining([
        'text_utf8',
        'sha256',
        'origin_json',
        'parse_json',
        'operation',
        'created_at',
      ]),
    );
    db.close();
  });

  it('round-trips settings as JSON', () => {
    const db = nodeStorageFactory.open(':memory:');
    runMigrations(db);
    expect(getSetting(db, 'missing')).toBeUndefined();
    setSetting(db, 'resolver.enabled', false);
    setSetting(db, 'trap.port', 1162);
    expect(getSetting<boolean>(db, 'resolver.enabled')).toBe(false);
    expect(getSetting<number>(db, 'trap.port')).toBe(1162);
    // upsert overwrites
    setSetting(db, 'resolver.enabled', true);
    expect(getSetting<boolean>(db, 'resolver.enabled')).toBe(true);
    db.close();
  });
});
