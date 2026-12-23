export const CONTROL_PLANE_SCHEMA_VERSION = 7 as const;

export interface ControlPlaneMigration {
  readonly id: number;
  readonly name: string;
  readonly up: string;
}

/**
 * The control database deliberately contains identity and authorization
 * metadata only. Tenant engine databases and SNMP credentials live elsewhere.
 * Every secret-shaped column is either an encrypted envelope or a one-way
 * password/token hash; the schema has no plaintext secret column.
 */
export const CONTROL_PLANE_MIGRATIONS: readonly ControlPlaneMigration[] = [
  {
    id: 1,
    name: 'control-plane-initial',
    up: `
      CREATE TABLE IF NOT EXISTS identities (
        id TEXT PRIMARY KEY,
        username_normalized TEXT NOT NULL UNIQUE,
        display_name TEXT NOT NULL,
        kind TEXT NOT NULL CHECK (kind IN ('local', 'oidc')),
        enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS password_credentials (
        identity_id TEXT PRIMARY KEY REFERENCES identities(id) ON DELETE CASCADE,
        password_hash TEXT NOT NULL,
        parameters_json TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS totp_factors (
        identity_id TEXT PRIMARY KEY REFERENCES identities(id) ON DELETE CASCADE,
        encrypted_secret TEXT NOT NULL,
        enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
        last_accepted_step INTEGER,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS recovery_codes (
        id TEXT PRIMARY KEY,
        identity_id TEXT NOT NULL REFERENCES identities(id) ON DELETE CASCADE,
        code_hash TEXT NOT NULL,
        used_at INTEGER,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS recovery_codes_identity_idx ON recovery_codes(identity_id, used_at);

      CREATE TABLE IF NOT EXISTS tenants (
        id TEXT PRIMARY KEY,
        slug TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS memberships (
        tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        identity_id TEXT NOT NULL REFERENCES identities(id) ON DELETE CASCADE,
        role TEXT NOT NULL CHECK (role IN ('appliance-admin', 'tenant-admin', 'operator', 'viewer')),
        enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (tenant_id, identity_id)
      );
      CREATE INDEX IF NOT EXISTS memberships_identity_idx ON memberships(identity_id, enabled);

      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        identity_id TEXT NOT NULL REFERENCES identities(id) ON DELETE CASCADE,
        token_hash TEXT NOT NULL UNIQUE,
        tenant_id TEXT REFERENCES tenants(id) ON DELETE SET NULL,
        created_at INTEGER NOT NULL,
        last_seen_at INTEGER NOT NULL,
        idle_expires_at INTEGER NOT NULL,
        absolute_expires_at INTEGER NOT NULL,
        revoked_at INTEGER
      );
      CREATE INDEX IF NOT EXISTS sessions_identity_idx ON sessions(identity_id, revoked_at);

      CREATE TABLE IF NOT EXISTS oidc_providers (
        id TEXT PRIMARY KEY,
        issuer TEXT NOT NULL UNIQUE,
        client_id TEXT NOT NULL,
        encrypted_client_secret TEXT,
        config_json TEXT NOT NULL,
        enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS external_identities (
        id TEXT PRIMARY KEY,
        provider_id TEXT NOT NULL REFERENCES oidc_providers(id) ON DELETE CASCADE,
        issuer TEXT NOT NULL,
        subject TEXT NOT NULL,
        identity_id TEXT NOT NULL REFERENCES identities(id) ON DELETE CASCADE,
        created_at INTEGER NOT NULL,
        UNIQUE (issuer, subject)
      );
      CREATE INDEX IF NOT EXISTS external_identities_identity_idx ON external_identities(identity_id);

      CREATE TABLE IF NOT EXISTS service_accounts (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        token_prefix TEXT NOT NULL,
        token_hash TEXT NOT NULL UNIQUE,
        scopes_json TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        expires_at INTEGER,
        revoked_at INTEGER
      );
      CREATE INDEX IF NOT EXISTS service_accounts_tenant_idx ON service_accounts(tenant_id, revoked_at);

      CREATE TABLE IF NOT EXISTS tenant_key_envelopes (
        tenant_id TEXT PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
        key_version INTEGER NOT NULL,
        encrypted_key TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        rotated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS bootstrap_tokens (
        id TEXT PRIMARY KEY,
        token_hash TEXT NOT NULL UNIQUE,
        expires_at INTEGER NOT NULL,
        consumed_at INTEGER,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS audit_events (
        id TEXT PRIMARY KEY,
        actor_identity_id TEXT REFERENCES identities(id) ON DELETE SET NULL,
        auth_kind TEXT NOT NULL CHECK (auth_kind IN ('local', 'oidc', 'service-account', 'bootstrap', 'anonymous')),
        tenant_id TEXT REFERENCES tenants(id) ON DELETE SET NULL,
        action TEXT NOT NULL,
        target_type TEXT,
        target_id TEXT,
        outcome TEXT NOT NULL,
        ip_address TEXT,
        request_id TEXT,
        metadata_json TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS audit_events_created_idx ON audit_events(created_at DESC, id DESC);
      CREATE INDEX IF NOT EXISTS audit_events_tenant_idx ON audit_events(tenant_id, created_at DESC);
    `,
  },
  {
    id: 2,
    name: 'control-plane-appliance-admin-break-glass',
    up: `
      ALTER TABLE identities ADD COLUMN appliance_admin INTEGER NOT NULL DEFAULT 0 CHECK (appliance_admin IN (0, 1));
      ALTER TABLE identities ADD COLUMN break_glass INTEGER NOT NULL DEFAULT 0 CHECK (break_glass IN (0, 1));
    `,
  },
  {
    id: 3,
    name: 'control-plane-worker-lifecycle',
    up: `
      CREATE TABLE IF NOT EXISTS worker_lifecycle_states (
        tenant_id TEXT PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
        state TEXT NOT NULL CHECK (state IN ('stopped', 'starting', 'ready', 'draining', 'failed', 'backoff', 'quarantined')),
        generation INTEGER NOT NULL DEFAULT 0 CHECK (typeof(generation) = 'integer' AND generation >= 0),
        reason TEXT,
        updated_at INTEGER NOT NULL
      );
    `,
  },
  {
    id: 4,
    name: 'control-plane-service-account-token-prefix',
    up: `
      CREATE INDEX IF NOT EXISTS service_accounts_token_prefix_idx ON service_accounts(token_prefix);
    `,
  },
  {
    id: 5,
    name: 'control-plane-administration',
    up: `
      ALTER TABLE identities ADD COLUMN revision INTEGER NOT NULL DEFAULT 1;
      ALTER TABLE tenants ADD COLUMN revision INTEGER NOT NULL DEFAULT 1;
      ALTER TABLE memberships ADD COLUMN revision INTEGER NOT NULL DEFAULT 1;
      ALTER TABLE memberships ADD COLUMN source TEXT NOT NULL DEFAULT 'manual';
      ALTER TABLE oidc_providers ADD COLUMN revision INTEGER NOT NULL DEFAULT 1;
      CREATE TABLE IF NOT EXISTS idempotency_keys (
        scope TEXT NOT NULL,
        key TEXT NOT NULL,
        request_hash TEXT NOT NULL,
        status INTEGER,
        response_json TEXT,
        expires_at INTEGER NOT NULL,
        PRIMARY KEY (scope, key)
      );
      CREATE TRIGGER IF NOT EXISTS audit_events_append_only BEFORE DELETE ON audit_events
        BEGIN SELECT RAISE(ABORT, 'audit events are append-only'); END;
    `,
  },
  {
    id: 6,
    name: 'control-plane-api-operations',
    // State of asynchronous API operations only; their results never leave server memory.
    up: `
      CREATE TABLE IF NOT EXISTS api_operations (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        record_json TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );
    `,
  },
  {
    id: 7,
    name: 'control-plane-appliance-settings',
    up: `
      CREATE TABLE IF NOT EXISTS appliance_settings (
        key TEXT PRIMARY KEY,
        value_json TEXT NOT NULL,
        revision INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
    `,
  },
];
