/**
 * The OpenID Connect exchange: provider configuration with draft/test/activate, the
 * authorization code flow with PKCE, state and nonce, and account linking. Tokens are
 * verified by openid-client, including the ID token signature against the issuer JWKS.
 */
import { randomBytes } from 'node:crypto';
import * as client from 'openid-client';
import {
  OidcSecurityError,
  OidcTransactionManager,
  validateOidcClaims,
  type OidcValidatedClaims,
} from './oidc';
import type { SessionCredentials, SessionService } from './sessions';
import {
  ControlConflictError,
  type ControlIdentity,
  type ControlOidcProviderRecord,
  type ControlPlaneStore,
  type ControlRole,
} from './store';
import { decryptTotpSecret, encryptTotpSecret } from './totp';

export const OIDC_CALLBACK_PATH = '/api/v1/auth/oidc/callback';
const MAX_PENDING_FLOWS = 1_000;

/** Roles a claim mapping may grant. Appliance administration is never mapped. */
export type OidcTenantRole = Extract<ControlRole, 'tenant-admin' | 'operator' | 'viewer'>;
const ROLE_RANK: Record<OidcTenantRole, number> = { viewer: 1, operator: 2, 'tenant-admin': 3 };

export interface OidcGrant {
  group: string;
  tenantId: string;
  role: OidcTenantRole;
}

export interface OidcProviderSettings {
  name: string;
  issuer: string;
  clientId: string;
  redirectUri: string;
  scopes: string[];
  groupsClaim: string;
  grants: OidcGrant[];
  /**
   * Who must also enter the local authenticator code after signing in through this provider
   * with a linked local account. Omitted means appliance administrators.
   */
  localSecondFactor?: OidcLocalSecondFactor;
}

export type OidcLocalSecondFactor = 'admins' | 'everyone' | 'off';

/** A sign-in that the provider accepted and the local second factor still has to confirm. */
export interface OidcFactorChallenge {
  challenge: string;
}

const FACTOR_CHALLENGE_TTL_MS = 5 * 60 * 1_000;

interface PendingFactor {
  identityId: string;
  providerId: string;
  expiresAt: number;
}

export interface OidcProviderView {
  id: string;
  enabled: boolean;
  revision: number;
  confirmed: OidcProviderSettings | null;
  draft: OidcProviderSettings | null;
  /** True when the current revision passed discovery and may be activated. */
  draftTested: boolean;
  hasClientSecret: boolean;
}

interface StoredConfig {
  confirmed: OidcProviderSettings | null;
  draft: OidcProviderSettings | null;
  draftSecret: string | null;
  testedRevision: number | null;
}

interface PendingFlow {
  providerId: string;
  manager: OidcTransactionManager;
  settings: OidcProviderSettings;
  secret: string | null;
  linkIdentityId: string | null;
  expiresAt: number;
}

export interface OidcServiceOptions {
  encryptionKey: Uint8Array;
  sessions: SessionService;
  now?: () => number;
  /** Replaces the network, for a local fake issuer in tests. */
  fetch?: client.CustomFetch;
}

export interface OidcSignIn extends SessionCredentials {
  identity: ControlIdentity;
  linked: boolean;
}

export type OidcCompletion = OidcSignIn | OidcFactorChallenge;

export class OidcService {
  private readonly pending = new Map<string, PendingFlow>();
  private readonly factors = new Map<string, PendingFactor>();
  private readonly now: () => number;

  constructor(
    private readonly store: ControlPlaneStore,
    private readonly options: OidcServiceOptions,
  ) {
    this.now = options.now ?? Date.now;
  }

  listProviders(): OidcProviderView[] {
    return this.store.listOidcProviders().map((record) => this.view(record));
  }

  getProvider(id: string): OidcProviderView | null {
    const record = this.store.getOidcProvider(id);
    return record ? this.view(record) : null;
  }

  /** What the sign-in screen may show before anyone is authenticated. */
  signInOptions(): { id: string; name: string }[] {
    return this.store.listOidcProviders().flatMap((record) => {
      const confirmed = stored(record).confirmed;
      return record.enabled && confirmed ? [{ id: record.id, name: confirmed.name }] : [];
    });
  }

  createProvider(settings: OidcProviderSettings, clientSecret: string | null): OidcProviderView {
    const draft = this.validateSettings(settings);
    const record = this.store.saveOidcProvider({
      issuer: draft.issuer,
      clientId: draft.clientId,
      encryptedClientSecret: null,
      enabled: true,
      config: {
        confirmed: null,
        draft,
        draftSecret: clientSecret ? this.seal(clientSecret) : null,
        testedRevision: null,
      } satisfies StoredConfig,
    });
    return this.view(record);
  }

  /** Changes are staged; the confirmed settings keep serving sign-ins until activation. */
  updateDraft(
    id: string,
    settings: OidcProviderSettings,
    clientSecret: string | null | undefined,
  ): OidcProviderView {
    const record = this.require(id);
    const config = stored(record);
    const draft = this.validateSettings(settings);
    if (draft.issuer !== record.issuer)
      throw new OidcSecurityError(
        'issuer_immutable',
        'The issuer of a provider cannot change; add a new provider instead.',
      );
    return this.view(
      this.save(record, {
        ...config,
        draft,
        draftSecret:
          clientSecret === undefined
            ? (config.draftSecret ?? record.encryptedClientSecret)
            : clientSecret
              ? this.seal(clientSecret)
              : null,
        testedRevision: null,
      }),
    );
  }

  /** Discovery and key retrieval against the draft (or confirmed) settings. */
  async testProvider(id: string): Promise<OidcProviderView> {
    const record = this.require(id);
    const config = stored(record);
    const settings = config.draft ?? config.confirmed;
    if (!settings) throw new OidcSecurityError('not_configured', 'The provider has no settings.');
    const configuration = await this.discover(settings, this.secretOf(record, config));
    const metadata = configuration.serverMetadata();
    for (const endpoint of ['authorization_endpoint', 'token_endpoint', 'jwks_uri'] as const)
      if (!metadata[endpoint]?.startsWith('https://'))
        throw new OidcSecurityError(
          'discovery_incomplete',
          `The issuer does not publish an HTTPS ${endpoint}.`,
        );
    const fetcher = this.options.fetch ?? ((url, init) => fetch(url, init as RequestInit));
    const keys = await fetcher(metadata.jwks_uri!, {
      method: 'GET',
      headers: { accept: 'application/json' },
      body: null,
      redirect: 'manual',
    });
    const body = keys.ok ? ((await keys.json()) as { keys?: unknown[] }) : {};
    if (!Array.isArray(body.keys) || body.keys.length === 0)
      throw new OidcSecurityError('discovery_incomplete', 'The issuer publishes no signing keys.');
    const current = this.require(id);
    if (current.revision !== record.revision)
      throw new OidcSecurityError('stale_revision', 'The provider changed during the test.');
    return this.view(this.save(current, { ...config, testedRevision: current.revision + 1 }));
  }

  activate(id: string): OidcProviderView {
    const record = this.require(id);
    const config = stored(record);
    if (!config.draft) throw new OidcSecurityError('no_draft', 'There are no changes to activate.');
    if (config.testedRevision !== record.revision)
      throw new OidcSecurityError(
        'not_tested',
        'Test the provider successfully before activating.',
      );
    const confirmed = config.draft;
    return this.view(
      this.store.saveOidcProvider({
        id,
        issuer: confirmed.issuer,
        clientId: confirmed.clientId,
        encryptedClientSecret: config.draftSecret,
        enabled: record.enabled,
        config: {
          confirmed,
          draft: null,
          draftSecret: null,
          testedRevision: null,
        } satisfies StoredConfig,
      }),
    );
  }

  setEnabled(id: string, enabled: boolean): OidcProviderView {
    const record = this.require(id);
    const config = stored(record);
    // Disabling is not a settings change, so a tested draft stays activatable.
    const testedRevision =
      config.testedRevision === record.revision ? record.revision + 1 : config.testedRevision;
    return this.view(
      this.store.saveOidcProvider({ ...record, config: { ...config, testedRevision }, enabled }),
    );
  }

  /** Builds the redirect to the provider; `linkIdentityId` links the result to that account. */
  async start(
    providerId: string,
    linkIdentityId: string | null = null,
  ): Promise<{ url: string; state: string }> {
    const record = this.require(providerId);
    const config = stored(record);
    const settings = config.confirmed;
    if (!record.enabled || !settings)
      throw new OidcSecurityError('provider_disabled', 'The OIDC provider is disabled.');
    const secret = record.encryptedClientSecret ? this.open(record.encryptedClientSecret) : null;
    const metadata = (await this.discover(settings, secret)).serverMetadata();
    const manager = new OidcTransactionManager(
      {
        id: record.id,
        issuer: settings.issuer,
        clientId: settings.clientId,
        redirectUri: settings.redirectUri,
        authorizationEndpoint: metadata.authorization_endpoint ?? '',
        enabled: true,
      },
      { now: this.now },
    );
    const request = manager.createAuthorizationRequest();
    const url = new URL(request.url);
    url.searchParams.set('scope', [...new Set(['openid', ...settings.scopes])].join(' '));
    this.prune();
    this.pending.set(request.state, {
      providerId: record.id,
      manager,
      settings,
      secret,
      linkIdentityId,
      expiresAt: request.expiresAt,
    });
    return { url: url.toString(), state: request.state };
  }

  /**
   * Finishes a flow. `browserState` is the value stored in the starting browser, so a
   * callback cannot be replayed into someone else's session.
   */
  async complete(input: {
    query: URLSearchParams;
    browserState: string | undefined;
    /** The signed-in account, which a link flow must still belong to. */
    sessionIdentityId?: string | null;
    ipAddress: string | null;
    requestId: string | null;
  }): Promise<OidcCompletion> {
    const state = input.query.get('state') ?? '';
    const flow = this.pending.get(state);
    this.pending.delete(state);
    if (
      !state ||
      !flow ||
      input.browserState !== state ||
      (flow.linkIdentityId && flow.linkIdentityId !== input.sessionIdentityId)
    )
      throw new OidcSecurityError('invalid_state', 'OIDC state is missing or does not match.');
    if (!this.require(flow.providerId).enabled)
      throw new OidcSecurityError('provider_disabled', 'The OIDC provider is disabled.');
    const transaction = flow.manager.consumeAuthorizationCallback({
      code: input.query.get('code') ?? '',
      state,
      redirectUri: flow.settings.redirectUri,
    });
    const configuration = await this.discover(flow.settings, flow.secret);
    const currentUrl = new URL(flow.settings.redirectUri);
    for (const [key, value] of input.query) currentUrl.searchParams.append(key, value);
    let claims: OidcValidatedClaims;
    try {
      const tokens = await client.authorizationCodeGrant(configuration, currentUrl, {
        pkceCodeVerifier: transaction.verifier,
        expectedNonce: transaction.nonce,
        expectedState: state,
        idTokenExpected: true,
      });
      claims = validateOidcClaims(tokens.claims(), {
        issuer: transaction.issuer,
        clientId: transaction.clientId,
        nonce: transaction.nonce,
        now: this.now(),
      });
    } catch (error) {
      if (error instanceof OidcSecurityError) throw error;
      throw new OidcSecurityError(
        'token_rejected',
        error instanceof Error ? error.message : 'The provider response was rejected.',
      );
    }
    return this.signIn(flow, claims, input);
  }

  private signIn(
    flow: PendingFlow,
    claims: OidcValidatedClaims,
    context: { ipAddress: string | null; requestId: string | null },
  ): OidcCompletion {
    return this.store.transaction(() => {
      const existing = this.store.findExternalIdentity(claims.iss, claims.sub);
      let identity: ControlIdentity | null = null;
      let linked = false;
      if (flow.linkIdentityId) {
        identity = this.store.getIdentity(flow.linkIdentityId);
        if (existing && existing.identityId !== flow.linkIdentityId)
          throw new ControlConflictError('duplicate', 'This external account is already linked.');
        linked = true;
      } else if (existing) {
        identity = this.store.getIdentity(existing.identityId);
      } else {
        // Accounts are never matched by name or email: only an explicit link joins them.
        const claimed = text(claims.preferred_username) ?? claims.sub;
        const username = `${claimed}@oidc-${flow.providerId.slice(0, 8)}`;
        identity = this.store.createIdentity({
          username: this.store.findIdentityByUsername(username)
            ? `${claims.sub}@oidc-${flow.providerId.slice(0, 8)}`
            : username,
          displayName: (text(claims.name) ?? claimed).slice(0, 160),
          kind: 'oidc',
        });
      }
      if (!identity?.enabled)
        throw new OidcSecurityError('identity_disabled', 'The account is disabled.');
      if (!existing)
        this.store.linkExternalIdentity({
          providerId: flow.providerId,
          issuer: claims.iss,
          subject: claims.sub,
          identityId: identity.id,
        });
      this.applyGrants(identity, flow, claims);
      // Linking starts from a session that already passed the local factor.
      if (!linked && this.needsLocalFactor(identity, flow.settings))
        return { challenge: this.challenge(identity.id, flow.providerId) };
      const credentials = this.options.sessions.create({ identityId: identity.id });
      this.store.appendAudit({
        actorIdentityId: identity.id,
        authKind: 'oidc',
        tenantId: null,
        action: linked ? 'identity.oidc.link' : 'auth.login',
        targetType: 'session',
        targetId: credentials.session.id,
        outcome: 'success',
        ipAddress: context.ipAddress,
        requestId: context.requestId,
        metadata: { providerId: flow.providerId },
      });
      return { ...credentials, identity, linked };
    });
  }

  private needsLocalFactor(identity: ControlIdentity, settings: OidcProviderSettings): boolean {
    const mode = settings.localSecondFactor ?? 'admins';
    if (mode === 'off' || (mode === 'admins' && !identity.applianceAdmin)) return false;
    return this.store.getTotpFactor(identity.id)?.enabled === true;
  }

  private challenge(identityId: string, providerId: string): string {
    this.prune();
    const token = randomBytes(32).toString('base64url');
    this.factors.set(token, {
      identityId,
      providerId,
      expiresAt: this.now() + FACTOR_CHALLENGE_TTL_MS,
    });
    return token;
  }

  /** Whose second factor a challenge waits for, or null when it is unknown or expired. */
  factorChallenge(token: string): { identityId: string } | null {
    const pending = this.factors.get(token);
    return pending && pending.expiresAt > this.now() ? { identityId: pending.identityId } : null;
  }

  /** Signs in once the caller has verified the challenged account's local factor. */
  completeFactor(
    token: string,
    context: { ipAddress: string | null; requestId: string | null },
  ): OidcSignIn {
    const pending = this.factors.get(token);
    this.factors.delete(token);
    const identity = pending && this.store.getIdentity(pending.identityId);
    if (
      !pending ||
      pending.expiresAt <= this.now() ||
      !identity?.enabled ||
      !this.store.getOidcProvider(pending.providerId)?.enabled
    )
      throw new OidcSecurityError('invalid_state', 'The sign-in expired; start it again.');
    const credentials = this.options.sessions.create({ identityId: identity.id });
    this.store.appendAudit({
      actorIdentityId: identity.id,
      authKind: 'oidc',
      tenantId: null,
      action: 'auth.login',
      targetType: 'session',
      targetId: credentials.session.id,
      outcome: 'success',
      ipAddress: context.ipAddress,
      requestId: context.requestId,
      metadata: { providerId: pending.providerId, localSecondFactor: true },
    });
    return { ...credentials, identity, linked: false };
  }

  /** Memberships owned by the mapping follow the claims; manual ones are never touched. */
  private applyGrants(
    identity: ControlIdentity,
    flow: PendingFlow,
    claims: OidcValidatedClaims,
  ): void {
    const raw = claims[flow.settings.groupsClaim];
    const groups = new Set(
      Array.isArray(raw) ? raw.filter((item): item is string => typeof item === 'string') : [],
    );
    const roles = new Map<string, OidcTenantRole>();
    for (const grant of flow.settings.grants) {
      if (!groups.has(grant.group) || !this.store.getTenant(grant.tenantId)?.enabled) continue;
      const current = roles.get(grant.tenantId);
      if (!current || ROLE_RANK[grant.role] > ROLE_RANK[current])
        roles.set(grant.tenantId, grant.role);
    }
    const source = `oidc:${flow.providerId}`;
    let changed = false;
    for (const membership of this.store.listMemberships()) {
      if (membership.identityId !== identity.id || membership.source !== source) continue;
      if (membership.enabled && !roles.has(membership.tenantId)) {
        this.store.upsertMembership({ ...membership, enabled: false });
        changed = true;
      }
    }
    for (const [tenantId, role] of roles) {
      const current = this.store.getMembership(tenantId, identity.id);
      if (current && current.source !== source) continue;
      if (current?.enabled && current.role === role) continue;
      this.store.upsertMembership({ tenantId, identityId: identity.id, role, source });
      changed = true;
    }
    if (changed) this.store.revokeOtherSessions(identity.id);
  }

  private validateSettings(settings: OidcProviderSettings): OidcProviderSettings {
    const fail = (message: string): never => {
      throw new OidcSecurityError('invalid_provider', message);
    };
    const name = settings.name.trim();
    const issuer = settings.issuer.trim();
    const clientId = settings.clientId.trim();
    if (!name || !clientId) fail('A name and a client ID are required.');
    for (const [label, value] of [
      ['issuer', issuer],
      ['redirect URI', settings.redirectUri],
    ] as const) {
      let url: URL | null = null;
      try {
        url = new URL(value);
      } catch {
        fail(`The ${label} must be an absolute HTTPS URL.`);
      }
      if (url!.protocol !== 'https:' || url!.username || url!.password || url!.hash)
        fail(`The ${label} must be an absolute HTTPS URL.`);
    }
    if (new URL(settings.redirectUri).pathname !== OIDC_CALLBACK_PATH)
      fail(`The redirect URI must end in ${OIDC_CALLBACK_PATH}.`);
    for (const grant of settings.grants) {
      if (
        !grant.group.trim() ||
        !(grant.role in ROLE_RANK) ||
        !this.store.getTenant(grant.tenantId)
      )
        fail('Every mapping needs a group, an existing tenant, and a tenant role.');
    }
    return {
      name,
      issuer,
      clientId,
      redirectUri: settings.redirectUri,
      scopes: settings.scopes.map((scope) => scope.trim()).filter(Boolean),
      groupsClaim: settings.groupsClaim.trim() || 'groups',
      grants: settings.grants.map((grant) => ({ ...grant, group: grant.group.trim() })),
      localSecondFactor: settings.localSecondFactor ?? 'admins',
    };
  }

  private async discover(
    settings: OidcProviderSettings,
    secret: string | null,
  ): Promise<client.Configuration> {
    let configuration: client.Configuration;
    try {
      configuration = await client.discovery(
        new URL(settings.issuer),
        settings.clientId,
        undefined,
        secret ? client.ClientSecretPost(secret) : client.None(),
        {
          timeout: 10,
          ...(this.options.fetch ? { [client.customFetch]: this.options.fetch } : {}),
        },
      );
    } catch (error) {
      throw new OidcSecurityError(
        'discovery_failed',
        error instanceof Error ? error.message : 'The issuer could not be discovered.',
      );
    }
    // Without this the ID token is trusted on the strength of TLS alone.
    client.enableNonRepudiationChecks(configuration);
    return configuration;
  }

  private require(id: string): ControlOidcProviderRecord {
    const record = this.store.getOidcProvider(id);
    if (!record) throw new ControlConflictError('not_found', 'Unknown OIDC provider.');
    return record;
  }

  private save(record: ControlOidcProviderRecord, config: StoredConfig): ControlOidcProviderRecord {
    return this.store.saveOidcProvider({ ...record, config: { ...config } });
  }

  private view(record: ControlOidcProviderRecord): OidcProviderView {
    const config = stored(record);
    return {
      id: record.id,
      enabled: record.enabled,
      revision: record.revision,
      confirmed: config.confirmed,
      draft: config.draft,
      draftTested: config.testedRevision === record.revision,
      hasClientSecret: Boolean(config.draft ? config.draftSecret : record.encryptedClientSecret),
    };
  }

  private secretOf(record: ControlOidcProviderRecord, config: StoredConfig): string | null {
    const sealed = config.draft ? config.draftSecret : record.encryptedClientSecret;
    return sealed ? this.open(sealed) : null;
  }

  private seal(value: string): string {
    return encryptTotpSecret(value, this.options.encryptionKey, this.now()).ciphertext;
  }

  private open(value: string): string {
    return decryptTotpSecret(value, this.options.encryptionKey);
  }

  private prune(): void {
    for (const [state, flow] of this.pending)
      if (flow.expiresAt <= this.now()) this.pending.delete(state);
    while (this.pending.size >= MAX_PENDING_FLOWS)
      this.pending.delete(this.pending.keys().next().value!);
    for (const [token, factor] of this.factors)
      if (factor.expiresAt <= this.now()) this.factors.delete(token);
    while (this.factors.size >= MAX_PENDING_FLOWS)
      this.factors.delete(this.factors.keys().next().value!);
  }
}

function stored(record: ControlOidcProviderRecord): StoredConfig {
  return record.config as unknown as StoredConfig;
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 && value.length <= 256 ? value : undefined;
}
