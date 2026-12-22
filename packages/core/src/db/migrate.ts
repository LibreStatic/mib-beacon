import type { StorageAdapter } from '@mibbeacon/transport';
import { normalizeTrapRuleActions } from '../automation/action-migration';

export interface Migration {
  id: number;
  name: string;
  up: string;
}

/**
 * Ordered migrations. Each feature phase appends its tables here (agents,
 * mib_modules, traps, …). The spike only needs schema_migrations + settings.
 */
export const MIGRATIONS: Migration[] = [
  {
    id: 1,
    name: 'init',
    up: `
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        applied_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value_json TEXT NOT NULL
      );
    `,
  },
  {
    id: 2,
    name: 'mib_modules',
    up: `
      CREATE TABLE IF NOT EXISTS mib_modules (
        name TEXT PRIMARY KEY,
        content TEXT NOT NULL,
        loaded_at INTEGER NOT NULL
      );
    `,
  },
  {
    id: 3,
    name: 'resolver',
    up: `
      CREATE TABLE IF NOT EXISTS resolver_sources (
        id TEXT PRIMARY KEY, kind TEXT NOT NULL, name TEXT NOT NULL,
        enabled INTEGER NOT NULL, priority INTEGER NOT NULL,
        built_in INTEGER NOT NULL DEFAULT 0, config_json TEXT NOT NULL,
        created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS resolver_cache (
        module TEXT PRIMARY KEY, content_key TEXT NOT NULL,
        source_id TEXT NOT NULL, location TEXT NOT NULL,
        warnings_json TEXT NOT NULL, size_bytes INTEGER NOT NULL,
        etag TEXT, stored_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS resolver_source_indexes (
        source_id TEXT NOT NULL, index_key TEXT NOT NULL,
        value_json TEXT NOT NULL, etag TEXT, updated_at INTEGER NOT NULL,
        PRIMARY KEY(source_id, index_key)
      );
      CREATE TABLE IF NOT EXISTS resolver_lookup_cache (
        kind TEXT NOT NULL, lookup_key TEXT NOT NULL, value_json TEXT NOT NULL,
        expires_at INTEGER NOT NULL, stored_at INTEGER NOT NULL,
        PRIMARY KEY(kind, lookup_key)
      );
      CREATE TABLE IF NOT EXISTS resolver_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT, handle_id TEXT NOT NULL,
        status TEXT NOT NULL, requested_json TEXT NOT NULL,
        result_json TEXT NOT NULL, started_at INTEGER NOT NULL, finished_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS resolver_cooldowns (
        source_id TEXT PRIMARY KEY, http_status INTEGER NOT NULL,
        until_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
      );
    `,
  },
  {
    id: 4,
    name: 'mib_content_addresses',
    up: `ALTER TABLE mib_modules ADD COLUMN content_key TEXT;`,
  },
  {
    id: 5,
    name: 'agents_and_groups',
    up: `
      CREATE TABLE IF NOT EXISTS agents (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        profile_json TEXT NOT NULL,
        community_ref TEXT,
        auth_ref TEXT,
        priv_ref TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        last_used_at INTEGER
      );
      CREATE TABLE IF NOT EXISTS agent_groups (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        agent_ids_json TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
    `,
  },
  {
    id: 6,
    name: 'query_artifacts',
    up: `
      CREATE TABLE IF NOT EXISTS operation_bookmarks (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, agent_id TEXT NOT NULL,
        oid TEXT NOT NULL, operation TEXT NOT NULL,
        created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS walk_snapshots (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, agent_name TEXT NOT NULL,
        base_oid TEXT NOT NULL, file_path TEXT NOT NULL,
        result_count INTEGER NOT NULL, created_at INTEGER NOT NULL
      );
    `,
  },
  {
    id: 7,
    name: 'traps',
    up: `
      CREATE TABLE IF NOT EXISTS traps (
        id TEXT PRIMARY KEY,
        received_at INTEGER NOT NULL,
        source_address TEXT NOT NULL,
        source_port INTEGER NOT NULL,
        version INTEGER NOT NULL,
        security_name TEXT,
        pdu_type INTEGER NOT NULL,
        trap_oid TEXT,
        trap_name TEXT,
        trap_description TEXT,
        expected_objects_json TEXT NOT NULL DEFAULT '[]',
        missing_objects_json TEXT NOT NULL DEFAULT '[]',
        extra_objects_json TEXT NOT NULL DEFAULT '[]',
        varbinds_json TEXT NOT NULL,
        raw_pdu_hex TEXT,
        parse_error TEXT,
        read_at INTEGER,
        severity TEXT,
        color TEXT,
        matched_rule_ids_json TEXT NOT NULL DEFAULT '[]'
      );
      CREATE INDEX IF NOT EXISTS traps_received_at_idx ON traps(received_at DESC);
      CREATE INDEX IF NOT EXISTS traps_source_idx ON traps(source_address);
      CREATE INDEX IF NOT EXISTS traps_oid_idx ON traps(trap_oid);
      CREATE INDEX IF NOT EXISTS traps_unread_idx ON traps(read_at, received_at DESC);

      CREATE TABLE IF NOT EXISTS trap_v3_users (
        name TEXT PRIMARY KEY,
        security_json TEXT NOT NULL,
        auth_ref TEXT,
        priv_ref TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS trap_saved_filters (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        query_json TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS trap_send_presets (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        agent_id TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS trap_rules (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        enabled INTEGER NOT NULL,
        priority INTEGER NOT NULL,
        condition_json TEXT NOT NULL,
        actions_json TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS trap_rules_priority_idx ON trap_rules(enabled, priority);
    `,
  },
  {
    id: 8,
    name: 'resolver_source_stats',
    up: `
      CREATE TABLE IF NOT EXISTS resolver_source_stats (
        source_id TEXT PRIMARY KEY,
        last_used_at INTEGER,
        last_result TEXT,
        cache_hits INTEGER NOT NULL DEFAULT 0
      );
    `,
  },
  {
    id: 9,
    name: 'tools_suite',
    up: `
      CREATE TABLE IF NOT EXISTS poll_series (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        agent_id TEXT NOT NULL,
        oid TEXT NOT NULL,
        interval_ms INTEGER NOT NULL,
        mode TEXT NOT NULL,
        counter_bits INTEGER NOT NULL DEFAULT 64,
        retention INTEGER NOT NULL DEFAULT 10000,
        paused INTEGER NOT NULL DEFAULT 0,
        error_count INTEGER NOT NULL DEFAULT 0,
        next_due_at INTEGER NOT NULL,
        last_error TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS poll_series_schedule_idx ON poll_series(paused, next_due_at, agent_id, interval_ms);
      CREATE TABLE IF NOT EXISTS poll_samples (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        series_id TEXT NOT NULL,
        sampled_at INTEGER NOT NULL,
        raw_value TEXT NOT NULL,
        value REAL,
        type_name TEXT,
        FOREIGN KEY(series_id) REFERENCES poll_series(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS poll_samples_series_time_idx ON poll_samples(series_id, sampled_at DESC);
      CREATE TABLE IF NOT EXISTS poll_watches (
        id TEXT PRIMARY KEY,
        series_id TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        operator TEXT,
        threshold REAL,
        threshold_mode TEXT NOT NULL DEFAULT 'value',
        breaching INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        FOREIGN KEY(series_id) REFERENCES poll_series(id) ON DELETE CASCADE
      );
      CREATE TABLE IF NOT EXISTS poll_charts (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        series_ids_json TEXT NOT NULL,
        hidden_series_ids_json TEXT NOT NULL DEFAULT '[]',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
    `,
  },
  {
    id: 10,
    name: 'pattern_traces',
    up: `
      ALTER TABLE poll_charts ADD COLUMN hidden_pattern_session_ids_json TEXT NOT NULL DEFAULT '[]';
      CREATE TABLE IF NOT EXISTS poll_pattern_sessions (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        mode TEXT NOT NULL,
        series_ids_json TEXT NOT NULL,
        chart_id TEXT,
        cadence_ms INTEGER NOT NULL,
        start_at INTEGER NOT NULL,
        end_at INTEGER NOT NULL,
        color TEXT NOT NULL,
        status TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS poll_pattern_sessions_status_idx
        ON poll_pattern_sessions(status, start_at DESC);
      CREATE TABLE IF NOT EXISTS poll_pattern_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id TEXT NOT NULL,
        series_id TEXT NOT NULL,
        hit_index INTEGER NOT NULL,
        hit_at INTEGER NOT NULL,
        elapsed_ms INTEGER NOT NULL,
        latency_ms INTEGER,
        status TEXT NOT NULL,
        error_message TEXT,
        FOREIGN KEY(session_id) REFERENCES poll_pattern_sessions(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS poll_pattern_events_session_series_time_idx
        ON poll_pattern_events(session_id, series_id, hit_at);
    `,
  },
  {
    id: 11,
    name: 'pattern_trace_operation_identity',
    up: `
      ALTER TABLE poll_pattern_sessions ADD COLUMN request_id TEXT;
      ALTER TABLE poll_pattern_sessions ADD COLUMN request_intent_json TEXT;
      ALTER TABLE poll_pattern_sessions ADD COLUMN operation_handle_id TEXT;
      CREATE UNIQUE INDEX IF NOT EXISTS poll_pattern_sessions_request_id_idx
      ON poll_pattern_sessions(request_id) WHERE request_id IS NOT NULL;
    `,
  },
  {
    id: 12,
    name: 'automation_runtime',
    up: `
      CREATE TABLE IF NOT EXISTS automation_profiles (
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL,
        name TEXT NOT NULL,
        config_json TEXT NOT NULL,
        secret_ref TEXT,
        enabled INTEGER NOT NULL DEFAULT 1,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS automation_runs (
        id TEXT PRIMARY KEY,
        trigger_json TEXT NOT NULL,
        action_id TEXT NOT NULL,
        action_kind TEXT NOT NULL,
        action_ordinal INTEGER NOT NULL,
        snapshot_json TEXT NOT NULL,
        state TEXT NOT NULL,
        attempt INTEGER NOT NULL DEFAULT 0,
        next_attempt_at INTEGER NOT NULL,
        lease_owner TEXT,
        lease_expires_at INTEGER,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        error_code TEXT,
        error_message TEXT,
        retry_of_run_id TEXT,
        output_summary_json TEXT,
        revision INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX IF NOT EXISTS automation_runs_due_idx
        ON automation_runs(state, next_attempt_at, action_ordinal, created_at);
      CREATE INDEX IF NOT EXISTS automation_runs_trigger_idx
        ON automation_runs(action_id, created_at);
      CREATE TABLE IF NOT EXISTS automation_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        run_id TEXT NOT NULL,
        from_state TEXT,
        to_state TEXT NOT NULL,
        at INTEGER NOT NULL,
        detail_json TEXT
      );
      CREATE INDEX IF NOT EXISTS automation_events_run_idx
        ON automation_events(run_id, id);
    `,
  },
  {
    id: 13,
    name: 'trap_rule_actions_v2',
    up: `SELECT 1;`,
  },
  {
    id: 14,
    name: 'watch_transition_actions',
    up: `
      ALTER TABLE poll_watches ADD COLUMN on_enter_actions_json TEXT NOT NULL DEFAULT '[]';
      ALTER TABLE poll_watches ADD COLUMN on_clear_actions_json TEXT NOT NULL DEFAULT '[]';
    `,
  },
  {
    id: 15,
    name: 'monitoring_exports',
    up: `
      CREATE TABLE IF NOT EXISTS monitoring_exports (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        revision INTEGER NOT NULL,
        format TEXT NOT NULL,
        version TEXT NOT NULL,
        draft_json TEXT NOT NULL,
        validation_json TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS monitoring_exports_updated_at
        ON monitoring_exports(updated_at DESC, id DESC);
    `,
  },
  {
    id: 16,
    name: 'mib_workspace_documents_and_revisions',
    up: `
      CREATE TABLE IF NOT EXISTS mib_workspace_documents (
        id TEXT PRIMARY KEY,
        module_name TEXT,
        title TEXT NOT NULL,
        source TEXT NOT NULL CHECK (source IN ('catalog-clone', 'upload', 'blank')),
        base_module_hash TEXT,
        confirmed_revision INTEGER NOT NULL DEFAULT 0,
        draft_revision INTEGER NOT NULL,
        dirty INTEGER NOT NULL DEFAULT 1,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS mib_workspace_documents_updated_at_idx
        ON mib_workspace_documents(updated_at DESC, id DESC);

      CREATE TABLE IF NOT EXISTS mib_workspace_revisions (
        document_id TEXT NOT NULL,
        revision INTEGER NOT NULL,
        text_utf8 TEXT NOT NULL,
        sha256 TEXT NOT NULL,
        origin_json TEXT NOT NULL,
        parse_json TEXT NOT NULL,
        operation TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        PRIMARY KEY(document_id, revision),
        FOREIGN KEY(document_id) REFERENCES mib_workspace_documents(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS mib_workspace_revisions_document_created_idx
        ON mib_workspace_revisions(document_id, created_at DESC, revision DESC);
    `,
  },
  {
    id: 17,
    name: 'resolver_source_health',
    up: `
      CREATE TABLE IF NOT EXISTS resolver_source_health (
        run_id TEXT PRIMARY KEY,
        source_id TEXT NOT NULL,
        state TEXT NOT NULL,
        stage TEXT NOT NULL,
        latency_ms INTEGER,
        checked_at INTEGER,
        next_due_at INTEGER,
        response_metadata_json TEXT NOT NULL DEFAULT '{}',
        error_message TEXT,
        revision INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX IF NOT EXISTS resolver_source_health_source_checked_idx
        ON resolver_source_health(source_id, checked_at DESC, run_id DESC);
      CREATE INDEX IF NOT EXISTS resolver_source_health_source_state_idx
      ON resolver_source_health(source_id, state, checked_at DESC);
    `,
  },
  {
    id: 18,
    name: 'mib_pack_persistence',
    up: `
      CREATE TABLE IF NOT EXISTS mib_pack_publishers (
        publisher TEXT NOT NULL,
        key_fingerprint TEXT NOT NULL,
        key_id TEXT NOT NULL,
        lineage_id TEXT NOT NULL,
        trusted INTEGER NOT NULL DEFAULT 1,
        first_seen_at INTEGER NOT NULL,
        last_seen_at INTEGER NOT NULL,
        PRIMARY KEY (publisher, key_fingerprint)
      );
      CREATE INDEX IF NOT EXISTS mib_pack_publishers_lineage_idx
        ON mib_pack_publishers(publisher, lineage_id, trusted);

      CREATE TABLE IF NOT EXISTS mib_pack_manifest_snapshots (
        id TEXT PRIMARY KEY,
        publisher TEXT NOT NULL,
        key_id TEXT NOT NULL,
        key_fingerprint TEXT NOT NULL,
        lineage_id TEXT NOT NULL,
        generated_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        manifest_hash TEXT NOT NULL,
        manifest_json TEXT NOT NULL,
        captured_at INTEGER NOT NULL,
        UNIQUE(publisher, key_fingerprint, generated_at, manifest_hash)
      );
      CREATE INDEX IF NOT EXISTS mib_pack_manifest_snapshots_order_idx
        ON mib_pack_manifest_snapshots(publisher, lineage_id, generated_at DESC);

      CREATE TABLE IF NOT EXISTS mib_pack_consents (
        publisher TEXT NOT NULL,
        pack_id TEXT NOT NULL,
        version TEXT NOT NULL,
        license_name TEXT NOT NULL,
        license_url TEXT NOT NULL,
        license_hash TEXT NOT NULL,
        consented_at INTEGER NOT NULL,
        consent_version INTEGER NOT NULL,
        PRIMARY KEY(publisher, pack_id)
      );

      CREATE TABLE IF NOT EXISTS mib_pack_versions (
        publisher TEXT NOT NULL,
        pack_id TEXT NOT NULL,
        version TEXT NOT NULL,
        manifest_snapshot_id TEXT NOT NULL,
        installed_at INTEGER NOT NULL,
        removed_at INTEGER,
        PRIMARY KEY(publisher, pack_id, version),
        FOREIGN KEY(manifest_snapshot_id) REFERENCES mib_pack_manifest_snapshots(id)
      );
      CREATE TABLE IF NOT EXISTS mib_pack_files (
        publisher TEXT NOT NULL,
        pack_id TEXT NOT NULL,
        version TEXT NOT NULL,
        module TEXT NOT NULL,
        sha256 TEXT NOT NULL,
        content_key TEXT NOT NULL,
        bytes INTEGER NOT NULL,
        PRIMARY KEY(publisher, pack_id, version, module),
        FOREIGN KEY(publisher, pack_id, version)
          REFERENCES mib_pack_versions(publisher, pack_id, version) ON DELETE CASCADE
      );
      CREATE TABLE IF NOT EXISTS mib_pack_installed (
        publisher TEXT NOT NULL,
        pack_id TEXT NOT NULL,
        version TEXT NOT NULL,
        state TEXT NOT NULL CHECK (state IN ('installed', 'removed', 'uncertain')),
        update_available_version TEXT,
        updated_at INTEGER NOT NULL,
        PRIMARY KEY(publisher, pack_id),
        FOREIGN KEY(publisher, pack_id, version)
          REFERENCES mib_pack_versions(publisher, pack_id, version)
      );
    `,
  },
  {
    id: 19,
    name: 'switch_map_snapshots',
    up: `
      CREATE TABLE IF NOT EXISTS switch_map_snapshots (
        id TEXT PRIMARY KEY,
        agent_id TEXT NOT NULL,
        captured_at INTEGER NOT NULL,
        payload_hash TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        warnings_json TEXT NOT NULL,
        row_count INTEGER NOT NULL,
        truncated INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS switch_map_snapshots_agent_time_idx
        ON switch_map_snapshots(agent_id, captured_at DESC, id DESC);
    `,
  },
  {
    id: 20,
    name: 'cisco_snapshot_history',
    up: `
      CREATE TABLE IF NOT EXISTS cisco_snapshot_snapshots (
        id TEXT PRIMARY KEY,
        agent_id TEXT NOT NULL,
        captured_at INTEGER NOT NULL,
        device_identity_json TEXT NOT NULL,
        section_states_json TEXT NOT NULL,
        warnings_json TEXT NOT NULL,
        payload_hash TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS cisco_snapshot_snapshots_agent_time_idx
        ON cisco_snapshot_snapshots(agent_id, captured_at DESC, id DESC);
    `,
  },
  {
    id: 21,
    name: 'poll_watches_many_per_series',
    up: `
      ALTER TABLE poll_series ADD COLUMN last_uptime INTEGER;
      CREATE TABLE poll_watches_next (
        id TEXT PRIMARY KEY,
        series_id TEXT NOT NULL,
        name TEXT NOT NULL,
        operator TEXT,
        threshold REAL,
        threshold_mode TEXT NOT NULL DEFAULT 'value',
        breaching INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        on_enter_actions_json TEXT NOT NULL DEFAULT '[]',
        on_clear_actions_json TEXT NOT NULL DEFAULT '[]',
        FOREIGN KEY(series_id) REFERENCES poll_series(id) ON DELETE CASCADE
      );
      INSERT INTO poll_watches_next
        SELECT id,series_id,name,operator,threshold,threshold_mode,breaching,created_at,updated_at,
               on_enter_actions_json,on_clear_actions_json
        FROM poll_watches;
      DROP TABLE poll_watches;
      ALTER TABLE poll_watches_next RENAME TO poll_watches;
      CREATE INDEX poll_watches_series_idx ON poll_watches(series_id);
    `,
  },
  {
    id: 22,
    name: 'automation_run_source',
    up: `
      ALTER TABLE automation_runs ADD COLUMN source_id TEXT;
      CREATE INDEX IF NOT EXISTS automation_runs_source_idx
        ON automation_runs(source_id, created_at);
    `,
  },
];

function migrateLegacyTrapActions(db: StorageAdapter): void {
  const rows = db.all<{ id: string; actions_json: string }>(
    'SELECT id, actions_json FROM trap_rules',
  );
  for (const row of rows) {
    try {
      const result = normalizeTrapRuleActions(JSON.parse(row.actions_json));
      db.run('UPDATE trap_rules SET actions_json = ? WHERE id = ?', [
        JSON.stringify(result.actions),
        row.id,
      ]);
    } catch {
      // A duplicate v2 ID is left for the rule editor to surface; migration never drops a rule.
    }
  }
}

/** Apply any migrations newer than the recorded version. Idempotent. */
export function runMigrations(db: StorageAdapter, migrations: Migration[] = MIGRATIONS): number {
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at INTEGER NOT NULL
  );`);
  const row = db.get<{ max: number | null }>('SELECT MAX(id) AS max FROM schema_migrations');
  const current = row?.max ?? 0;
  let applied = 0;
  for (const m of migrations.slice().sort((a, b) => a.id - b.id)) {
    if (m.id <= current) continue;
    db.transaction(() => {
      db.exec(m.up);
      if (m.id === 13) migrateLegacyTrapActions(db);
      db.run('INSERT INTO schema_migrations (id, name, applied_at) VALUES (?, ?, ?)', [
        m.id,
        m.name,
        Date.now(),
      ]);
    });
    applied++;
  }
  return applied;
}

export function getSetting<T>(db: StorageAdapter, key: string): T | undefined {
  const row = db.get<{ value_json: string }>('SELECT value_json FROM settings WHERE key = ?', [
    key,
  ]);
  return row ? (JSON.parse(row.value_json) as T) : undefined;
}

export function setSetting(db: StorageAdapter, key: string, value: unknown): void {
  db.run(
    `INSERT INTO settings (key, value_json) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json`,
    [key, JSON.stringify(value)],
  );
}
