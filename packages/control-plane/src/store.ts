import { createHash, randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { CONTROL_PLANE_MIGRATIONS, CONTROL_PLANE_SCHEMA_VERSION } from './schema';

export type ControlIdentityKind = 'local' | 'oidc';
export type ControlRole = 'appliance-admin' | 'tenant-admin' | 'operator' | 'viewer';
export type ControlAuthKind = 'local' | 'oidc' | 'service-account' | 'bootstrap' | 'anonymous';
export const CONTROL_WORKER_LIFECYCLE_STATES = [
  'stopped',
  'starting',
  'ready',
  'draining',
  'failed',
  'backoff',
  'quarantined',
] as const;
export type ControlWorkerLifecycleState = (typeof CONTROL_WORKER_LIFECYCLE_STATES)[number];

export interface ControlIdentity {
  id: string;
  usernameNormalized: string;
  displayName: string;
  kind: ControlIdentityKind;
  applianceAdmin: boolean;
  breakGlass: boolean;
  enabled: boolean;
  createdAt: number;
  updatedAt: number;
  revision: number;
}

export interface ControlTenant {
  id: string;
  slug: string;
  name: string;
  enabled: boolean;
  createdAt: number;
  updatedAt: number;
  revision: number;
}

export interface ControlTenantKeyEnvelope {
  tenantId: string;
  keyVersion: number;
  encryptedKey: string;
  createdAt: number;
  rotatedAt: number;
}

export interface ControlMembership {
  tenantId: string;
  identityId: string;
  role: ControlRole;
  enabled: boolean;
  createdAt: number;
  updatedAt: number;
  revision: number;
  /** 'manual', or 'oidc:<providerId>' for a grant owned by a claim mapping. */
  source: string;
}

export interface ControlOidcProviderRecord {
  id: string;
  issuer: string;
  clientId: string;
  encryptedClientSecret: string | null;
  config: Record<string, unknown>;
  enabled: boolean;
  revision: number;
  createdAt: number;
  updatedAt: number;
}

export interface ControlExternalIdentity {
  id: string;
  providerId: string;
  issuer: string;
  subject: string;
  identityId: string;
  createdAt: number;
}

export type IdempotencyClaim =
  | { state: 'new' }
  | { state: 'mismatch' }
  | { state: 'pending' }
  | { state: 'full' }
  | { state: 'done'; status: number; body: unknown };

/** Replies are kept for a day in a database every tenant shares. */
export const MAX_IDEMPOTENCY_KEYS_PER_CALLER = 2_000;
export const MAX_IDEMPOTENCY_BYTES_PER_CALLER = 2 * 1024 * 1024;
export const MAX_IDEMPOTENCY_BYTES_PER_TENANT = 16 * 1024 * 1024;

/** An administrative change the store refuses because it would break an invariant. */
export class ControlConflictError extends Error {
  constructor(
    readonly code: 'last_admin' | 'break_glass' | 'duplicate' | 'not_found' | 'last_tenant_admin' | 'conflict',
    message: string,
  ) {
    super(message);
    this.name = 'ControlConflictError';
  }
}

export interface ControlAuditEvent {
  id: string;
  actorIdentityId: string | null;
  authKind: ControlAuthKind;
  tenantId: string | null;
  action: string;
  targetType: string | null;
  targetId: string | null;
  outcome: string;
  ipAddress: string | null;
  requestId: string | null;
  metadata: Record<string, unknown>;
  createdAt: number;
}

export interface ControlPasswordCredential {
  identityId: string;
  passwordHash: string;
  parameters: Record<string, unknown>;
  updatedAt: number;
}

export interface ControlTotpFactor {
  identityId: string;
  encryptedSecret: string;
  enabled: boolean;
  lastAcceptedStep: number | null;
  updatedAt: number;
}

export interface ControlSession {
  id: string;
  identityId: string;
  tokenHash: string;
  tenantId: string | null;
  createdAt: number;
  lastSeenAt: number;
  idleExpiresAt: number;
  absoluteExpiresAt: number;
  revokedAt: number | null;
}

export interface ControlServiceAccount {
  id: string;
  tenantId: string;
  name: string;
  tokenPrefix: string;
  tokenHash: string;
  scopes: string[];
  createdAt: number;
  expiresAt: number | null;
  revokedAt: number | null;
}

export interface ControlWorkerLifecycle {
  tenantId: string;
  state: ControlWorkerLifecycleState;
  generation: number;
  reason: string | null;
  updatedAt: number;
}

interface IdentityRow {
  id: string;
  username_normalized: string;
  display_name: string;
  kind: ControlIdentityKind;
  appliance_admin: number;
  break_glass: number;
  enabled: number;
  created_at: number;
  updated_at: number;
  revision: number;
}

interface TenantRow {
  id: string;
  slug: string;
  name: string;
  enabled: number;
  created_at: number;
  updated_at: number;
  revision: number;
}

interface TenantKeyEnvelopeRow {
  tenant_id: string;
  key_version: number;
  encrypted_key: string;
  created_at: number;
  rotated_at: number;
}

interface MembershipRow {
  tenant_id: string;
  identity_id: string;
  role: ControlRole;
  enabled: number;
  created_at: number;
  updated_at: number;
  revision: number;
  source: string;
}

interface OidcProviderRow {
  id: string;
  issuer: string;
  client_id: string;
  encrypted_client_secret: string | null;
  config_json: string;
  enabled: number;
  revision: number;
  created_at: number;
  updated_at: number;
}

interface ExternalIdentityRow {
  id: string;
  provider_id: string;
  issuer: string;
  subject: string;
  identity_id: string;
  created_at: number;
}

interface PasswordCredentialRow {
  identity_id: string;
  password_hash: string;
  parameters_json: string;
  updated_at: number;
}

interface TotpFactorRow {
  identity_id: string;
  encrypted_secret: string;
  enabled: number;
  last_accepted_step: number | null;
  updated_at: number;
}

interface SessionRow {
  id: string;
  identity_id: string;
  token_hash: string;
  tenant_id: string | null;
  created_at: number;
  last_seen_at: number;
  idle_expires_at: number;
  absolute_expires_at: number;
  revoked_at: number | null;
}

interface AuditRow {
  id: string;
  actor_identity_id: string | null;
  auth_kind: ControlAuthKind;
  tenant_id: string | null;
  action: string;
  target_type: string | null;
  target_id: string | null;
  outcome: string;
  ip_address: string | null;
  request_id: string | null;
  metadata_json: string;
  created_at: number;
}

interface ServiceAccountRow {
  id: string;
  tenant_id: string;
  name: string;
  token_prefix: string;
  token_hash: string;
  scopes_json: string;
  created_at: number;
  expires_at: number | null;
  revoked_at: number | null;
}

interface WorkerLifecycleRow {
  tenant_id: string;
  state: ControlWorkerLifecycleState;
  generation: number;
  reason: string | null;
  updated_at: number;
}

interface MigrationRow {
  id: number;
  name: string;
}

const normalizeUsername = (value: string): string =>
  value.trim().normalize('NFKC').toLocaleLowerCase('en-US');
const normalizeSlug = (value: string): string =>
  value.trim().normalize('NFKC').toLocaleLowerCase('en-US');
const asBool = (value: number): boolean => value === 1;

export function hashOpaqueToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

export class ControlPlaneStore {
  private readonly db: DatabaseSync;
  private closed = false;
  private transactionDepth = 0;

  constructor(
    filePath = ':memory:',
    private readonly now: () => number = Date.now,
  ) {
    this.db = new DatabaseSync(filePath);
    if (filePath !== ':memory:') this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.migrate();
  }

  get schemaVersion(): number {
    const row = this.db.prepare('SELECT MAX(id) AS id FROM control_schema_migrations').get() as
      { id?: number } | undefined;
    return Number(row?.id ?? 0);
  }

  migrate(): void {
    this.db.exec(`CREATE TABLE IF NOT EXISTS control_schema_migrations (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at INTEGER NOT NULL
    );`);
    const applied = new Set(
      (
        this.db
          .prepare('SELECT id, name FROM control_schema_migrations ORDER BY id')
          .all() as unknown as MigrationRow[]
      ).map((row) => row.id),
    );
    for (const migration of CONTROL_PLANE_MIGRATIONS) {
      if (applied.has(migration.id)) continue;
      this.db.exec('BEGIN');
      try {
        this.db.exec(migration.up);
        this.db
          .prepare('INSERT INTO control_schema_migrations (id, name, applied_at) VALUES (?, ?, ?)')
          .run(migration.id, migration.name, this.now());
        this.db.exec('COMMIT');
      } catch (error) {
        this.db.exec('ROLLBACK');
        throw error;
      }
    }
    if (this.schemaVersion !== CONTROL_PLANE_SCHEMA_VERSION)
      throw new Error('Control-plane schema migration did not reach the expected version');
  }

  createIdentity(input: {
    username: string;
    displayName: string;
    kind?: ControlIdentityKind;
    applianceAdmin?: boolean;
    breakGlass?: boolean;
  }): ControlIdentity {
    const now = this.now();
    const id = randomUUID();
    const usernameNormalized = normalizeUsername(input.username);
    if (!usernameNormalized) throw new Error('Identity username cannot be blank.');
    const displayName = input.displayName.trim();
    if (!displayName) throw new Error('Identity display name cannot be blank.');
    this.db
      .prepare(
        `INSERT INTO identities
      (id, username_normalized, display_name, kind, appliance_admin, break_glass, enabled, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`,
      )
      .run(
        id,
        usernameNormalized,
        displayName,
        input.kind ?? 'local',
        input.applianceAdmin ? 1 : 0,
        input.breakGlass ? 1 : 0,
        now,
        now,
      );
    return this.getIdentity(id)!;
  }

  getIdentity(id: string): ControlIdentity | null {
    const row = this.db.prepare('SELECT * FROM identities WHERE id = ?').get(id) as
      IdentityRow | undefined;
    return row ? identity(row) : null;
  }

  findIdentityByUsername(username: string): ControlIdentity | null {
    const row = this.db
      .prepare('SELECT * FROM identities WHERE username_normalized = ?')
      .get(normalizeUsername(username)) as IdentityRow | undefined;
    return row ? identity(row) : null;
  }

  listIdentities(): ControlIdentity[] {
    return (
      this.db
        .prepare('SELECT * FROM identities ORDER BY username_normalized, id')
        .all() as unknown as IdentityRow[]
    ).map(identity);
  }

  setPasswordCredential(input: {
    identityId: string;
    passwordHash: string;
    parameters: Record<string, unknown>;
  }): ControlPasswordCredential {
    const now = this.now();
    this.db
      .prepare(
        `INSERT INTO password_credentials (identity_id, password_hash, parameters_json, updated_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(identity_id) DO UPDATE SET password_hash = excluded.password_hash,
        parameters_json = excluded.parameters_json, updated_at = excluded.updated_at`,
      )
      .run(input.identityId, input.passwordHash, JSON.stringify(input.parameters), now);
    return this.getPasswordCredential(input.identityId)!;
  }

  getPasswordCredential(identityId: string): ControlPasswordCredential | null {
    const row = this.db
      .prepare('SELECT * FROM password_credentials WHERE identity_id = ?')
      .get(identityId) as PasswordCredentialRow | undefined;
    return row
      ? {
          identityId: row.identity_id,
          passwordHash: row.password_hash,
          parameters: JSON.parse(row.parameters_json) as Record<string, unknown>,
          updatedAt: row.updated_at,
        }
      : null;
  }

  setTotpFactor(input: {
    identityId: string;
    encryptedSecret: string;
    enabled?: boolean;
    lastAcceptedStep?: number | null;
  }): ControlTotpFactor {
    const now = this.now();
    this.db
      .prepare(
        `INSERT INTO totp_factors (identity_id, encrypted_secret, enabled, last_accepted_step, updated_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(identity_id) DO UPDATE SET encrypted_secret = excluded.encrypted_secret,
        enabled = excluded.enabled, last_accepted_step = excluded.last_accepted_step, updated_at = excluded.updated_at`,
      )
      .run(
        input.identityId,
        input.encryptedSecret,
        input.enabled === false ? 0 : 1,
        input.lastAcceptedStep ?? null,
        now,
      );
    return this.getTotpFactor(input.identityId)!;
  }

  getTotpFactor(identityId: string): ControlTotpFactor | null {
    const row = this.db
      .prepare('SELECT * FROM totp_factors WHERE identity_id = ?')
      .get(identityId) as TotpFactorRow | undefined;
    return row
      ? {
          identityId: row.identity_id,
          encryptedSecret: row.encrypted_secret,
          enabled: asBool(row.enabled),
          lastAcceptedStep: row.last_accepted_step,
          updatedAt: row.updated_at,
        }
      : null;
  }

  updateTotpLastAcceptedStep(identityId: string, step: number): ControlTotpFactor {
    if (!this.tryUpdateTotpLastAcceptedStep(identityId, step)) {
      throw new Error(`TOTP factor replay or unknown identity: ${identityId}`);
    }
    return this.getTotpFactor(identityId)!;
  }

  tryUpdateTotpLastAcceptedStep(identityId: string, step: number): boolean {
    const result = this.db
      .prepare(
        'UPDATE totp_factors SET last_accepted_step = ?, updated_at = ? WHERE identity_id = ? AND (last_accepted_step IS NULL OR last_accepted_step < ?)',
      )
      .run(step, this.now(), identityId, step);
    return Number(result.changes) === 1;
  }

  addRecoveryCode(input: { id?: string; identityId: string; codeHash: string }): string {
    const id = input.id ?? randomUUID();
    this.db
      .prepare(
        'INSERT INTO recovery_codes (id, identity_id, code_hash, used_at, created_at) VALUES (?, ?, ?, NULL, ?)',
      )
      .run(id, input.identityId, input.codeHash, this.now());
    return id;
  }

  replaceRecoveryCodes(input: { identityId: string; codeHashes: string[] }): void {
    this.transaction(() => {
      this.db.prepare('DELETE FROM recovery_codes WHERE identity_id = ?').run(input.identityId);
      for (const codeHash of input.codeHashes)
        this.addRecoveryCode({ identityId: input.identityId, codeHash });
    });
  }

  listRecoveryCodeHashes(identityId: string): string[] {
    const rows = this.db
      .prepare(
        'SELECT code_hash FROM recovery_codes WHERE identity_id = ? AND used_at IS NULL ORDER BY created_at, id',
      )
      .all(identityId) as unknown as Array<{ code_hash: string }>;
    return rows.map((row) => row.code_hash);
  }

  consumeRecoveryCode(identityId: string, codeHash: string): boolean {
    const result = this.db
      .prepare(
        'UPDATE recovery_codes SET used_at = ? WHERE identity_id = ? AND code_hash = ? AND used_at IS NULL',
      )
      .run(this.now(), identityId, codeHash);
    return Number(result.changes) === 1;
  }

  createSession(input: {
    identityId: string;
    token: string;
    tenantId?: string | null;
    idleExpiresAt: number;
    absoluteExpiresAt: number;
  }): ControlSession {
    const now = this.now();
    const id = randomUUID();
    this.db
      .prepare(
        `INSERT INTO sessions
      (id, identity_id, token_hash, tenant_id, created_at, last_seen_at, idle_expires_at, absolute_expires_at, revoked_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
      )
      .run(
        id,
        input.identityId,
        hashOpaqueToken(input.token),
        input.tenantId ?? null,
        now,
        now,
        input.idleExpiresAt,
        input.absoluteExpiresAt,
      );
    return this.getSession(id)!;
  }

  getSession(id: string): ControlSession | null {
    const row = this.db.prepare('SELECT * FROM sessions WHERE id = ?').get(id) as
      SessionRow | undefined;
    return row ? session(row) : null;
  }

  getSessionByToken(token: string): ControlSession | null {
    const row = this.db
      .prepare('SELECT * FROM sessions WHERE token_hash = ?')
      .get(hashOpaqueToken(token)) as SessionRow | undefined;
    return row ? session(row) : null;
  }

  touchSession(id: string, lastSeenAt: number, idleExpiresAt: number): boolean {
    const result = this.db
      .prepare(
        'UPDATE sessions SET last_seen_at = ?, idle_expires_at = ? WHERE id = ? AND revoked_at IS NULL',
      )
      .run(lastSeenAt, idleExpiresAt, id);
    return Number(result.changes) === 1;
  }

  revokeSession(id: string): boolean {
    const result = this.db
      .prepare('UPDATE sessions SET revoked_at = COALESCE(revoked_at, ?) WHERE id = ?')
      .run(this.now(), id);
    return Number(result.changes) === 1;
  }

  revokeOtherSessions(identityId: string, keepSessionId?: string): number {
    const result = keepSessionId
      ? this.db
          .prepare(
            'UPDATE sessions SET revoked_at = COALESCE(revoked_at, ?) WHERE identity_id = ? AND id <> ? AND revoked_at IS NULL',
          )
          .run(this.now(), identityId, keepSessionId)
      : this.db
          .prepare(
            'UPDATE sessions SET revoked_at = COALESCE(revoked_at, ?) WHERE identity_id = ? AND revoked_at IS NULL',
          )
          .run(this.now(), identityId);
    return Number(result.changes);
  }

  /** Ends the sessions bound to one tenant; the account stays signed in elsewhere. */
  revokeTenantSessions(identityId: string, tenantId: string): number {
    const result = this.db
      .prepare(
        'UPDATE sessions SET revoked_at = ? WHERE identity_id = ? AND tenant_id = ? AND revoked_at IS NULL',
      )
      .run(this.now(), identityId, tenantId);
    return Number(result.changes);
  }

  listAuditEvents(): ControlAuditEvent[] {
    return (
      this.db
        .prepare('SELECT * FROM audit_events ORDER BY created_at DESC, id DESC')
        .all() as unknown as AuditRow[]
    ).map(audit);
  }

  setIdentityEnabled(id: string, enabled: boolean): ControlIdentity {
    const identity = this.getIdentity(id);
    if (!identity) throw new Error(`Unknown identity: ${id}`);
    if (!enabled && identity.breakGlass)
      throw new Error(
        'Break-glass identity requires an explicit replacement appliance-admin confirmation.',
      );
    if (!enabled && identity.enabled && identity.applianceAdmin && this.countEnabledAdmins() <= 1)
      throw new Error('The last enabled appliance-admin cannot be disabled.');
    const result = this.db
      .prepare(
        'UPDATE identities SET enabled = ?, updated_at = ?, revision = revision + 1 WHERE id = ?',
      )
      .run(enabled ? 1 : 0, this.now(), id);
    if (Number(result.changes) !== 1) throw new Error(`Unknown identity: ${id}`);
    return this.getIdentity(id)!;
  }

  private countEnabledAdmins(): number {
    const row = this.db
      .prepare('SELECT COUNT(*) AS total FROM identities WHERE appliance_admin = 1 AND enabled = 1')
      .get() as { total: number };
    return Number(row.total);
  }

  setIdentityKind(id: string, kind: ControlIdentityKind): ControlIdentity {
    const identity = this.getIdentity(id);
    if (!identity) throw new Error(`Unknown identity: ${id}`);
    if (identity.breakGlass && kind !== 'local')
      throw new Error('Break-glass identity must remain a local identity.');
    const result = this.db
      .prepare('UPDATE identities SET kind = ?, updated_at = ? WHERE id = ?')
      .run(kind, this.now(), id);
    if (Number(result.changes) !== 1) throw new Error(`Unknown identity: ${id}`);
    return this.getIdentity(id)!;
  }

  disableBreakGlassIdentity(input: {
    identityId: string;
    replacementIdentityId: string;
    confirmation: string;
    actorIdentityId?: string | null;
    requestId?: string | null;
    ipAddress?: string | null;
  }): ControlIdentity {
    return this.transaction(() => {
      const identity = this.getIdentity(input.identityId);
      const replacement = this.getIdentity(input.replacementIdentityId);
      if (!identity?.breakGlass || identity.kind !== 'local')
        throw new Error('Unknown local break-glass identity.');
      if (
        !replacement?.applianceAdmin ||
        replacement.kind !== 'local' ||
        !replacement.enabled ||
        replacement.id === identity.id
      ) {
        throw new Error('Replacement must be a distinct enabled local appliance-admin.');
      }
      if (
        input.confirmation.trim().normalize('NFKC').toLocaleLowerCase('en-US') !==
        replacement.usernameNormalized
      ) {
        throw new Error(
          'Replacement confirmation must name the replacement appliance-admin username.',
        );
      }
      const result = this.db
        .prepare(
          'UPDATE identities SET enabled = 0, updated_at = ? WHERE id = ? AND enabled = 1 AND break_glass = 1',
        )
        .run(this.now(), identity.id);
      if (Number(result.changes) !== 1)
        throw new Error('Break-glass identity is already disabled.');
      // The protection moves with the confirmed replacement so it cannot be disabled silently.
      this.db
        .prepare('UPDATE identities SET break_glass = 0, updated_at = ? WHERE id = ?')
        .run(this.now(), identity.id);
      this.db
        .prepare('UPDATE identities SET break_glass = 1, updated_at = ? WHERE id = ?')
        .run(this.now(), replacement.id);
      this.appendAudit({
        actorIdentityId: input.actorIdentityId ?? replacement.id,
        authKind: 'local',
        tenantId: null,
        action: 'identity.break-glass.disable',
        targetType: 'identity',
        targetId: identity.id,
        outcome: 'success',
        ipAddress: input.ipAddress ?? null,
        requestId: input.requestId ?? null,
        metadata: { replacementIdentityId: replacement.id },
      });
      return this.getIdentity(identity.id)!;
    });
  }

  createBootstrapToken(input: { tokenHash: string; expiresAt: number }): boolean {
    return this.transaction(() => {
      if (this.count('identities') !== 0) return false;
      const active = this.db
        .prepare(
          'SELECT id FROM bootstrap_tokens WHERE consumed_at IS NULL AND expires_at > ? LIMIT 1',
        )
        .get(this.now());
      if (active) return false;
      this.db
        .prepare(
          'INSERT INTO bootstrap_tokens (id, token_hash, expires_at, consumed_at, created_at) VALUES (?, ?, ?, NULL, ?)',
        )
        .run(randomUUID(), input.tokenHash, input.expiresAt, this.now());
      return true;
    });
  }

  consumeBootstrapTokenAndCreateLocalAdmin(input: {
    tokenHash: string;
    username: string;
    displayName: string;
    passwordHash: string;
    passwordParameters: Record<string, unknown>;
  }): ControlIdentity | null {
    return this.transaction(() => {
      if (this.count('identities') !== 0) return null;
      const result = this.db
        .prepare(
          'UPDATE bootstrap_tokens SET consumed_at = ? WHERE token_hash = ? AND consumed_at IS NULL AND expires_at > ?',
        )
        .run(this.now(), input.tokenHash, this.now());
      if (Number(result.changes) !== 1) return null;
      const identity = this.createIdentity({
        username: input.username,
        displayName: input.displayName,
        kind: 'local',
        applianceAdmin: true,
        breakGlass: true,
      });
      this.setPasswordCredential({
        identityId: identity.id,
        passwordHash: input.passwordHash,
        parameters: input.passwordParameters,
      });
      this.appendAudit({
        actorIdentityId: identity.id,
        authKind: 'bootstrap',
        tenantId: null,
        action: 'identity.bootstrap.create',
        targetType: 'identity',
        targetId: identity.id,
        outcome: 'success',
        ipAddress: null,
        requestId: null,
        metadata: {},
      });
      return identity;
    });
  }

  createTenant(input: { slug: string; name: string }): ControlTenant {
    const now = this.now();
    const id = randomUUID();
    const slug = normalizeSlug(input.slug);
    const name = input.name.trim();
    if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(slug))
      throw new Error('Tenant slug must contain lowercase letters, numbers, or hyphens.');
    if (!name) throw new Error('Tenant name cannot be blank.');
    this.db
      .prepare(
        `INSERT INTO tenants (id, slug, name, enabled, created_at, updated_at)
      VALUES (?, ?, ?, 1, ?, ?)`,
      )
      .run(id, slug, name, now, now);
    return this.getTenant(id)!;
  }

  getTenant(id: string): ControlTenant | null {
    const row = this.db.prepare('SELECT * FROM tenants WHERE id = ?').get(id) as
      TenantRow | undefined;
    return row ? tenant(row) : null;
  }

  listTenants(): ControlTenant[] {
    return (
      this.db.prepare('SELECT * FROM tenants ORDER BY slug, id').all() as unknown as TenantRow[]
    ).map(tenant);
  }

  setTenantKeyEnvelope(input: {
    tenantId: string;
    keyVersion: number;
    encryptedKey: string;
  }): ControlTenantKeyEnvelope {
    if (!Number.isSafeInteger(input.keyVersion) || input.keyVersion <= 0)
      throw new RangeError('Tenant key version must be a positive safe integer.');
    if (!input.encryptedKey || input.encryptedKey.length > 16 * 1024)
      throw new Error('Tenant key envelope is invalid.');
    const now = this.now();
    const current = this.getTenantKeyEnvelope(input.tenantId);
    if (current && input.keyVersion < current.keyVersion) return current;
    this.db
      .prepare(
        `INSERT INTO tenant_key_envelopes (tenant_id, key_version, encrypted_key, created_at, rotated_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(tenant_id) DO UPDATE SET key_version = excluded.key_version,
        encrypted_key = excluded.encrypted_key, rotated_at = excluded.rotated_at
        WHERE excluded.key_version >= tenant_key_envelopes.key_version`,
      )
      .run(input.tenantId, input.keyVersion, input.encryptedKey, current?.createdAt ?? now, now);
    return this.getTenantKeyEnvelope(input.tenantId)!;
  }

  getTenantKeyEnvelope(tenantId: string): ControlTenantKeyEnvelope | null {
    const row = this.db
      .prepare('SELECT * FROM tenant_key_envelopes WHERE tenant_id = ?')
      .get(tenantId) as TenantKeyEnvelopeRow | undefined;
    return row ? tenantKeyEnvelope(row) : null;
  }

  upsertMembership(input: {
    tenantId: string;
    identityId: string;
    role: ControlRole;
    enabled?: boolean;
    source?: string;
  }): ControlMembership {
    const now = this.now();
    this.db
      .prepare(
        `INSERT INTO memberships (tenant_id, identity_id, role, enabled, created_at, updated_at, source)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(tenant_id, identity_id) DO UPDATE SET role = excluded.role, enabled = excluded.enabled,
        updated_at = excluded.updated_at, source = excluded.source, revision = memberships.revision + 1`,
      )
      .run(
        input.tenantId,
        input.identityId,
        input.role,
        input.enabled === false ? 0 : 1,
        now,
        now,
        input.source ?? 'manual',
      );
    return this.getMembership(input.tenantId, input.identityId)!;
  }

  getMembership(tenantId: string, identityId: string): ControlMembership | null {
    const row = this.db
      .prepare('SELECT * FROM memberships WHERE tenant_id = ? AND identity_id = ?')
      .get(tenantId, identityId) as MembershipRow | undefined;
    return row ? membership(row) : null;
  }

  listMemberships(tenantId?: string): ControlMembership[] {
    const rows = tenantId
      ? this.db
          .prepare('SELECT * FROM memberships WHERE tenant_id = ? ORDER BY identity_id')
          .all(tenantId)
      : this.db.prepare('SELECT * FROM memberships ORDER BY tenant_id, identity_id').all();
    return (rows as unknown as MembershipRow[]).map(membership);
  }

  createServiceAccount(input: {
    tenantId: string;
    name: string;
    tokenPrefix: string;
    tokenHash: string;
    scopes: string[];
    expiresAt?: number | null;
  }): ControlServiceAccount {
    const id = randomUUID();
    const name = input.name.trim();
    if (!name) throw new Error('Service account name cannot be blank.');
    this.db
      .prepare(
        `INSERT INTO service_accounts
      (id, tenant_id, name, token_prefix, token_hash, scopes_json, created_at, expires_at, revoked_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
      )
      .run(
        id,
        input.tenantId,
        name,
        input.tokenPrefix,
        input.tokenHash,
        JSON.stringify([...input.scopes].sort()),
        this.now(),
        input.expiresAt ?? null,
      );
    return this.getServiceAccount(id)!;
  }

  getServiceAccount(id: string): ControlServiceAccount | null {
    const row = this.db.prepare('SELECT * FROM service_accounts WHERE id = ?').get(id) as
      ServiceAccountRow | undefined;
    return row ? serviceAccount(row) : null;
  }

  getServiceAccountByTokenHash(tokenHash: string): ControlServiceAccount | null {
    const row = this.db
      .prepare('SELECT * FROM service_accounts WHERE token_hash = ?')
      .get(tokenHash) as ServiceAccountRow | undefined;
    return row ? serviceAccount(row) : null;
  }

  listServiceAccounts(tenantId?: string): ControlServiceAccount[] {
    const rows = tenantId
      ? this.db
          .prepare('SELECT * FROM service_accounts WHERE tenant_id = ? ORDER BY name, id')
          .all(tenantId)
      : this.db.prepare('SELECT * FROM service_accounts ORDER BY tenant_id, name, id').all();
    return (rows as unknown as ServiceAccountRow[]).map(serviceAccount);
  }

  /** Indexed lookup so authentication verifies at most the matching candidates. */
  findServiceAccountsByTokenPrefix(tokenPrefix: string): ControlServiceAccount[] {
    const rows = this.db
      .prepare('SELECT id FROM service_accounts WHERE token_prefix = ? ORDER BY id')
      .all(tokenPrefix) as unknown as { id: string }[];
    return rows.map((row) => this.getServiceAccount(row.id)!);
  }

  revokeServiceAccount(id: string): boolean {
    const result = this.db
      .prepare('UPDATE service_accounts SET revoked_at = COALESCE(revoked_at, ?) WHERE id = ?')
      .run(this.now(), id);
    return Number(result.changes) === 1;
  }

  upsertWorkerLifecycleState(input: {
    tenantId: string;
    state: ControlWorkerLifecycleState;
    generation?: number;
    reason?: string | null;
  }): ControlWorkerLifecycle {
    if (!isControlWorkerLifecycleState(input.state))
      throw new Error(`Invalid worker lifecycle state: ${String(input.state)}`);
    const current = this.getWorkerLifecycleState(input.tenantId);
    const generation = input.generation ?? current?.generation ?? 0;
    if (!Number.isSafeInteger(generation) || generation < 0)
      throw new RangeError('Worker lifecycle generation must be a non-negative safe integer.');
    if (current && generation < current.generation) return current;
    this.db
      .prepare(
        `INSERT INTO worker_lifecycle_states (tenant_id, state, generation, reason, updated_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(tenant_id) DO UPDATE SET state = excluded.state, generation = excluded.generation,
        reason = excluded.reason, updated_at = excluded.updated_at
        WHERE excluded.generation >= worker_lifecycle_states.generation`,
      )
      .run(input.tenantId, input.state, generation, input.reason ?? null, this.now());
    return this.getWorkerLifecycleState(input.tenantId)!;
  }

  getWorkerLifecycleState(tenantId: string): ControlWorkerLifecycle | null {
    const row = this.db
      .prepare('SELECT * FROM worker_lifecycle_states WHERE tenant_id = ?')
      .get(tenantId) as WorkerLifecycleRow | undefined;
    return row ? workerLifecycle(row) : null;
  }

  listWorkerLifecycleStates(): ControlWorkerLifecycle[] {
    return (
      this.db
        .prepare('SELECT * FROM worker_lifecycle_states ORDER BY tenant_id')
        .all() as unknown as WorkerLifecycleRow[]
    ).map(workerLifecycle);
  }

  appendAudit(
    input: Omit<ControlAuditEvent, 'id' | 'createdAt'> & { id?: string; createdAt?: number },
  ): ControlAuditEvent {
    const event: ControlAuditEvent = {
      id: input.id ?? randomUUID(),
      actorIdentityId: input.actorIdentityId,
      authKind: input.authKind,
      tenantId: input.tenantId,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId,
      outcome: input.outcome,
      ipAddress: input.ipAddress,
      requestId: input.requestId,
      metadata: sanitizeMetadata(input.metadata),
      createdAt: input.createdAt ?? this.now(),
    };
    this.db
      .prepare(
        `INSERT INTO audit_events
      (id, actor_identity_id, auth_kind, tenant_id, action, target_type, target_id, outcome, ip_address, request_id, metadata_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        event.id,
        event.actorIdentityId,
        event.authKind,
        event.tenantId,
        event.action,
        event.targetType,
        event.targetId,
        event.outcome,
        event.ipAddress,
        event.requestId,
        JSON.stringify(event.metadata),
        event.createdAt,
      );
    return event;
  }

  /** Profile, privilege, and enablement changes; losing access ends every session. */
  updateIdentity(
    id: string,
    patch: { displayName?: string; applianceAdmin?: boolean; enabled?: boolean },
  ): ControlIdentity {
    return this.transaction(() => {
      const current = this.getIdentity(id);
      if (!current) throw new ControlConflictError('not_found', 'Unknown identity.');
      const displayName = patch.displayName?.trim() ?? current.displayName;
      if (!displayName) throw new Error('Identity display name cannot be blank.');
      const applianceAdmin = patch.applianceAdmin ?? current.applianceAdmin;
      const enabled = patch.enabled ?? current.enabled;
      const losesAdmin = current.applianceAdmin && current.enabled && (!applianceAdmin || !enabled);
      if (current.breakGlass && (!applianceAdmin || !enabled))
        throw new ControlConflictError(
          'break_glass',
          'The break-glass administrator needs a confirmed replacement first.',
        );
      if (losesAdmin && this.countEnabledAdmins() <= 1)
        throw new ControlConflictError(
          'last_admin',
          'The last enabled appliance administrator cannot be removed.',
        );
      this.db
        .prepare(
          `UPDATE identities SET display_name = ?, appliance_admin = ?, enabled = ?,
             updated_at = ?, revision = revision + 1 WHERE id = ?`,
        )
        .run(displayName, applianceAdmin ? 1 : 0, enabled ? 1 : 0, this.now(), id);
      if (applianceAdmin !== current.applianceAdmin || enabled !== current.enabled)
        this.revokeOtherSessions(id);
      return this.getIdentity(id)!;
    });
  }

  updateTenant(id: string, patch: { name?: string; enabled?: boolean }): ControlTenant {
    const current = this.getTenant(id);
    if (!current) throw new ControlConflictError('not_found', 'Unknown tenant.');
    const name = patch.name?.trim() ?? current.name;
    if (!name) throw new Error('Tenant name cannot be blank.');
    this.db
      .prepare(
        'UPDATE tenants SET name = ?, enabled = ?, updated_at = ?, revision = revision + 1 WHERE id = ?',
      )
      .run(name, (patch.enabled ?? current.enabled) ? 1 : 0, this.now(), id);
    return this.getTenant(id)!;
  }

  /** Sessions that can still authenticate. */
  listActiveSessions(identityId?: string): ControlSession[] {
    const now = this.now();
    const rows = this.db
      .prepare(
        `SELECT * FROM sessions WHERE revoked_at IS NULL AND idle_expires_at > ?
           AND absolute_expires_at > ? AND (? IS NULL OR identity_id = ?)
         ORDER BY last_seen_at DESC, id`,
      )
      .all(now, now, identityId ?? null, identityId ?? null);
    return (rows as unknown as SessionRow[]).map(session);
  }

  pageAuditEvents(input: {
    tenantId?: string;
    after?: { createdAt: number; id: string };
    limit: number;
  }): ControlAuditEvent[] {
    const rows = this.db
      .prepare(
        `SELECT * FROM audit_events WHERE (? IS NULL OR tenant_id = ?)
           AND (? IS NULL OR created_at < ? OR (created_at = ? AND id < ?))
         ORDER BY created_at DESC, id DESC LIMIT ?`,
      )
      .all(
        input.tenantId ?? null,
        input.tenantId ?? null,
        input.after?.createdAt ?? null,
        input.after?.createdAt ?? null,
        input.after?.createdAt ?? null,
        input.after?.id ?? null,
        input.limit,
      );
    return (rows as unknown as AuditRow[]).map(audit);
  }

  listOidcProviders(): ControlOidcProviderRecord[] {
    return (
      this.db
        .prepare('SELECT * FROM oidc_providers ORDER BY created_at, id')
        .all() as unknown as OidcProviderRow[]
    ).map(oidcProvider);
  }

  getOidcProvider(id: string): ControlOidcProviderRecord | null {
    const row = this.db.prepare('SELECT * FROM oidc_providers WHERE id = ?').get(id) as
      OidcProviderRow | undefined;
    return row ? oidcProvider(row) : null;
  }

  saveOidcProvider(input: {
    id?: string;
    issuer: string;
    clientId: string;
    encryptedClientSecret: string | null;
    config: Record<string, unknown>;
    enabled: boolean;
  }): ControlOidcProviderRecord {
    const id = input.id ?? randomUUID();
    const now = this.now();
    if (this.listOidcProviders().some((other) => other.issuer === input.issuer && other.id !== id))
      throw new ControlConflictError('duplicate', 'A provider with this issuer already exists.');
    this.db
      .prepare(
        `INSERT INTO oidc_providers
           (id, issuer, client_id, encrypted_client_secret, config_json, enabled, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET issuer = excluded.issuer, client_id = excluded.client_id,
           encrypted_client_secret = excluded.encrypted_client_secret,
           config_json = excluded.config_json, enabled = excluded.enabled,
           updated_at = excluded.updated_at, revision = oidc_providers.revision + 1`,
      )
      .run(
        id,
        input.issuer,
        input.clientId,
        input.encryptedClientSecret,
        JSON.stringify(input.config),
        input.enabled ? 1 : 0,
        now,
        now,
      );
    return this.getOidcProvider(id)!;
  }

  findExternalIdentity(issuer: string, subject: string): ControlExternalIdentity | null {
    const row = this.db
      .prepare('SELECT * FROM external_identities WHERE issuer = ? AND subject = ?')
      .get(issuer, subject) as ExternalIdentityRow | undefined;
    return row ? externalIdentity(row) : null;
  }

  listExternalIdentities(identityId: string): ControlExternalIdentity[] {
    return (
      this.db
        .prepare('SELECT * FROM external_identities WHERE identity_id = ? ORDER BY created_at, id')
        .all(identityId) as unknown as ExternalIdentityRow[]
    ).map(externalIdentity);
  }

  linkExternalIdentity(input: {
    providerId: string;
    issuer: string;
    subject: string;
    identityId: string;
  }): ControlExternalIdentity {
    const existing = this.findExternalIdentity(input.issuer, input.subject);
    if (existing) {
      if (existing.identityId === input.identityId) return existing;
      throw new ControlConflictError('duplicate', 'This external account is already linked.');
    }
    this.db
      .prepare(
        `INSERT INTO external_identities (id, provider_id, issuer, subject, identity_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(
        randomUUID(),
        input.providerId,
        input.issuer,
        input.subject,
        input.identityId,
        this.now(),
      );
    return this.findExternalIdentity(input.issuer, input.subject)!;
  }

  unlinkExternalIdentity(identityId: string, id: string): boolean {
    const result = this.db
      .prepare('DELETE FROM external_identities WHERE id = ? AND identity_id = ?')
      .run(id, identityId);
    return Number(result.changes) === 1;
  }

  /** Reserves an idempotency key, or reports what the earlier request with it did. */
  claimIdempotencyKey(input: {
    scope: string;
    key: string;
    requestHash: string;
    expiresAt: number;
  }): IdempotencyClaim {
    return this.transaction((): IdempotencyClaim => {
      this.db.prepare('DELETE FROM idempotency_keys WHERE expires_at <= ?').run(this.now());
      const row = this.db
        .prepare(
          'SELECT request_hash, status, response_json FROM idempotency_keys WHERE scope = ? AND key = ?',
        )
        .get(input.scope, input.key) as
        { request_hash: string; status: number | null; response_json: string | null } | undefined;
      if (!row) {
        const caller = input.scope.split('|').slice(0, 2).join('|') + '|';
        if (this.idempotencyUsage(caller).rows >= MAX_IDEMPOTENCY_KEYS_PER_CALLER)
          return { state: 'full' };
        this.db
          .prepare(
            'INSERT INTO idempotency_keys (scope, key, request_hash, expires_at) VALUES (?, ?, ?, ?)',
          )
          .run(input.scope, input.key, input.requestHash, input.expiresAt);
        return { state: 'new' };
      }
      if (row.request_hash !== input.requestHash) return { state: 'mismatch' };
      if (row.status === null) return { state: 'pending' };
      return {
        state: 'done',
        status: row.status,
        body: row.response_json === null ? null : (JSON.parse(row.response_json) as unknown),
      };
    });
  }

  /**
   * Rewrites request hashes stored by an earlier release, so no unkeyed hash of a request
   * body (which may hold a password) stays in the database. Replays keep working.
   */
  rekeyIdempotencyHashes(keyed: (plain: string) => string): void {
    this.transaction(() => {
      this.db.prepare('DELETE FROM idempotency_keys WHERE expires_at <= ?').run(this.now());
      const rows = this.db
        .prepare(
          "SELECT DISTINCT request_hash AS hash FROM idempotency_keys WHERE request_hash NOT LIKE 'h1:%'",
        )
        .all() as unknown as { hash: string }[];
      const update = this.db.prepare(
        'UPDATE idempotency_keys SET request_hash = ? WHERE request_hash = ?',
      );
      for (const { hash } of rows) update.run(keyed(hash), hash);
    });
  }

  /** Keeps the reply of a claimed key, unless its caller or tenant has no room for it. */
  completeIdempotencyKey(scope: string, key: string, status: number, body: unknown): void {
    let json = body === undefined ? null : JSON.stringify(body);
    if (json !== null) {
      const [tenant, actor] = scope.split('|');
      if (
        this.idempotencyUsage(`${tenant}|${actor}|`).bytes + json.length >
          MAX_IDEMPOTENCY_BYTES_PER_CALLER ||
        this.idempotencyUsage(`${tenant}|`).bytes + json.length > MAX_IDEMPOTENCY_BYTES_PER_TENANT
      )
        json = JSON.stringify({ $omitted: null });
    }
    this.db
      .prepare(
        'UPDATE idempotency_keys SET status = ?, response_json = ? WHERE scope = ? AND key = ?',
      )
      .run(status, json, scope, key);
  }

  private idempotencyUsage(prefix: string): { rows: number; bytes: number } {
    return this.db
      .prepare(
        `SELECT COUNT(*) AS rows, COALESCE(SUM(LENGTH(response_json)), 0) AS bytes
         FROM idempotency_keys WHERE substr(scope, 1, ?) = ?`,
      )
      .get(prefix.length, prefix) as { rows: number; bytes: number };
  }

  releaseIdempotencyKey(scope: string, key: string): void {
    this.db.prepare('DELETE FROM idempotency_keys WHERE scope = ? AND key = ?').run(scope, key);
  }

  getApplianceSetting(key: string): { value: unknown; revision: number } | null {
    const row = this.db
      .prepare('SELECT value_json, revision FROM appliance_settings WHERE key = ?')
      .get(key) as { value_json: string; revision: number } | undefined;
    return row
      ? { value: JSON.parse(row.value_json) as unknown, revision: row.revision }
      : null;
  }

  /** Writes only over the revision the caller read; 0 stands for "not set yet". */
  setApplianceSetting(key: string, value: unknown, expectedRevision: number): number {
    return this.transaction(() => {
      if ((this.getApplianceSetting(key)?.revision ?? 0) !== expectedRevision)
        throw new ControlConflictError('conflict', 'The setting was changed in the meantime.');
      this.db
        .prepare(
          `INSERT INTO appliance_settings (key, value_json, revision, updated_at) VALUES (?, ?, ?, ?)
           ON CONFLICT (key) DO UPDATE SET value_json = excluded.value_json,
             revision = excluded.revision, updated_at = excluded.updated_at`,
        )
        .run(key, JSON.stringify(value), expectedRevision + 1, this.now());
      return expectedRevision + 1;
    });
  }

  /** Remembers an asynchronous API operation, so a restart can still report it. */
  saveApiOperation(id: string, tenantId: string, record: object): void {
    this.db
      .prepare(
        `INSERT INTO api_operations (id, tenant_id, record_json, updated_at) VALUES (?, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET record_json = excluded.record_json,
           updated_at = excluded.updated_at`,
      )
      .run(id, tenantId, JSON.stringify(record), this.now());
  }

  listApiOperations(): { id: string; tenantId: string; record: unknown }[] {
    const rows = this.db
      .prepare('SELECT id, tenant_id, record_json FROM api_operations ORDER BY updated_at, rowid')
      .all() as unknown as { id: string; tenant_id: string; record_json: string }[];
    return rows.map((row) => ({
      id: row.id,
      tenantId: row.tenant_id,
      record: JSON.parse(row.record_json) as unknown,
    }));
  }

  deleteApiOperation(id: string): void {
    this.db.prepare('DELETE FROM api_operations WHERE id = ?').run(id);
  }

  count(table: string): number {
    if (!/^[a-z_]+$/.test(table)) throw new Error('Invalid control-plane table name.');
    const row = this.db.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get() as {
      count: number;
    };
    return Number(row.count);
  }

  transaction<T>(fn: () => T): T {
    const outermost = this.transactionDepth === 0;
    if (outermost) this.db.exec('BEGIN');
    this.transactionDepth += 1;
    try {
      const result = fn();
      this.transactionDepth -= 1;
      if (outermost) this.db.exec('COMMIT');
      return result;
    } catch (error) {
      this.transactionDepth = Math.max(0, this.transactionDepth - 1);
      if (outermost) this.db.exec('ROLLBACK');
      throw error;
    }
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.db.close();
  }
}

function identity(row: IdentityRow): ControlIdentity {
  return {
    id: row.id,
    usernameNormalized: row.username_normalized,
    displayName: row.display_name,
    kind: row.kind,
    applianceAdmin: asBool(row.appliance_admin),
    breakGlass: asBool(row.break_glass),
    enabled: asBool(row.enabled),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    revision: row.revision,
  };
}

function tenant(row: TenantRow): ControlTenant {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    enabled: asBool(row.enabled),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    revision: row.revision,
  };
}

function oidcProvider(row: OidcProviderRow): ControlOidcProviderRecord {
  return {
    id: row.id,
    issuer: row.issuer,
    clientId: row.client_id,
    encryptedClientSecret: row.encrypted_client_secret,
    config: JSON.parse(row.config_json) as Record<string, unknown>,
    enabled: asBool(row.enabled),
    revision: row.revision,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function externalIdentity(row: ExternalIdentityRow): ControlExternalIdentity {
  return {
    id: row.id,
    providerId: row.provider_id,
    issuer: row.issuer,
    subject: row.subject,
    identityId: row.identity_id,
    createdAt: row.created_at,
  };
}

function tenantKeyEnvelope(row: TenantKeyEnvelopeRow): ControlTenantKeyEnvelope {
  return {
    tenantId: row.tenant_id,
    keyVersion: row.key_version,
    encryptedKey: row.encrypted_key,
    createdAt: row.created_at,
    rotatedAt: row.rotated_at,
  };
}

function membership(row: MembershipRow): ControlMembership {
  return {
    tenantId: row.tenant_id,
    identityId: row.identity_id,
    role: row.role,
    enabled: asBool(row.enabled),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    revision: row.revision,
    source: row.source,
  };
}

function session(row: SessionRow): ControlSession {
  return {
    id: row.id,
    identityId: row.identity_id,
    tokenHash: row.token_hash,
    tenantId: row.tenant_id,
    createdAt: row.created_at,
    lastSeenAt: row.last_seen_at,
    idleExpiresAt: row.idle_expires_at,
    absoluteExpiresAt: row.absolute_expires_at,
    revokedAt: row.revoked_at,
  };
}

function audit(row: AuditRow): ControlAuditEvent {
  return {
    id: row.id,
    actorIdentityId: row.actor_identity_id,
    authKind: row.auth_kind,
    tenantId: row.tenant_id,
    action: row.action,
    targetType: row.target_type,
    targetId: row.target_id,
    outcome: row.outcome,
    ipAddress: row.ip_address,
    requestId: row.request_id,
    metadata: JSON.parse(row.metadata_json) as Record<string, unknown>,
    createdAt: row.created_at,
  };
}

function serviceAccount(row: ServiceAccountRow): ControlServiceAccount {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    name: row.name,
    tokenPrefix: row.token_prefix,
    tokenHash: row.token_hash,
    scopes: JSON.parse(row.scopes_json) as string[],
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    revokedAt: row.revoked_at,
  };
}

function workerLifecycle(row: WorkerLifecycleRow): ControlWorkerLifecycle {
  return {
    tenantId: row.tenant_id,
    state: row.state,
    generation: row.generation,
    reason: row.reason,
    updatedAt: row.updated_at,
  };
}

export function isControlWorkerLifecycleState(
  value: unknown,
): value is ControlWorkerLifecycleState {
  return (
    typeof value === 'string' &&
    (CONTROL_WORKER_LIFECYCLE_STATES as readonly string[]).includes(value)
  );
}

function sanitizeMetadata(value: Record<string, unknown>): Record<string, unknown> {
  const forbidden =
    /(password|passwd|totp|token|secret|private.?key|credential|community|auth|priv)/i;
  const walk = (item: unknown, path: string): unknown => {
    if (forbidden.test(path)) return '[REDACTED]';
    if (typeof item === 'string') return item.length > 1_000 ? `${item.slice(0, 997)}…` : item;
    if (Array.isArray(item))
      return item.slice(0, 100).map((child, index) => walk(child, `${path}[${index}]`));
    if (item && typeof item === 'object') {
      return Object.fromEntries(
        Object.entries(item)
          .slice(0, 100)
          .map(([key, child]) => [key, walk(child, `${path}.${key}`)]),
      );
    }
    return item;
  };
  return walk(value, 'metadata') as Record<string, unknown>;
}
