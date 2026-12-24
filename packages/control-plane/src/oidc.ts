import { createHash, randomBytes } from 'node:crypto';

export const DEFAULT_OIDC_TRANSACTION_TTL_MS = 10 * 60 * 1_000;
export const MIN_OIDC_TRANSACTION_TTL_MS = 1_000;
export const MAX_OIDC_TRANSACTION_TTL_MS = 15 * 60 * 1_000;
export const OIDC_CLOCK_SKEW_SECONDS = 60;

export type OidcRole = 'appliance-admin' | 'tenant-admin' | 'operator' | 'viewer';

export interface OidcProvider {
  readonly id: string;
  readonly issuer: string;
  readonly clientId: string;
  readonly redirectUri: string;
  readonly authorizationEndpoint: string;
  readonly enabled: boolean;
}

export interface OidcClaimMapping {
  readonly groupsClaim?: string;
  readonly roleByGroup: Readonly<Record<string, readonly OidcRole[]>>;
  readonly tenantByGroup: Readonly<Record<string, readonly string[]>>;
  readonly usernameClaim?: string;
  readonly displayNameClaim?: string;
}

export interface OidcAuthorizationRequest {
  readonly url: string;
  readonly state: string;
  readonly expiresAt: number;
}

export interface OidcAuthorizationCallback {
  readonly code: string;
  readonly state: string;
  readonly redirectUri: string;
}

export interface OidcClaims {
  readonly iss: string;
  readonly sub: string;
  readonly aud: string | readonly string[];
  readonly nonce: string;
  readonly iat: number;
  readonly exp: number;
  readonly [claim: string]: unknown;
}

export interface OidcValidatedClaims extends OidcClaims {
  readonly azp?: string;
}

export interface OidcMappedClaims {
  readonly subject: string;
  readonly username?: string;
  readonly displayName?: string;
  readonly groups: readonly string[];
  readonly roles: readonly OidcRole[];
  readonly tenantIds: readonly string[];
}

interface OidcTransaction {
  readonly state: string;
  readonly nonce: string;
  readonly verifier: string;
  readonly providerId: string;
  readonly issuer: string;
  readonly clientId: string;
  readonly redirectUri: string;
  readonly expiresAt: number;
}

export class OidcSecurityError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
    this.name = 'OidcSecurityError';
  }
}

export class OidcProviderDisabledError extends OidcSecurityError {
  constructor() {
    super('provider_disabled', 'The OIDC provider is disabled.');
    this.name = 'OidcProviderDisabledError';
  }
}

export class OidcTransactionManager {
  private readonly transactions = new Map<string, OidcTransaction>();
  private readonly ttlMs: number;
  private readonly now: () => number;

  constructor(
    private readonly provider: OidcProvider,
    options: { readonly ttlMs?: number; readonly now?: () => number } = {},
  ) {
    const ttlMs = options.ttlMs ?? DEFAULT_OIDC_TRANSACTION_TTL_MS;
    if (!Number.isInteger(ttlMs) || ttlMs < MIN_OIDC_TRANSACTION_TTL_MS || ttlMs > MAX_OIDC_TRANSACTION_TTL_MS) {
      throw new RangeError('OIDC transaction TTL is outside the safe bounds.');
    }
    this.ttlMs = ttlMs;
    this.now = options.now ?? Date.now;
    assertExactRedirectUri(provider.redirectUri);
    assertAbsoluteUrl(provider.authorizationEndpoint);
    if (!provider.issuer || !provider.clientId || !provider.id) throw new TypeError('OIDC provider fields are required.');
  }

  createAuthorizationRequest(): OidcAuthorizationRequest {
    this.assertEnabled();
    this.removeExpired();
    const state = randomToken();
    const nonce = randomToken();
    const verifier = randomToken(32);
    const expiresAt = this.now() + this.ttlMs;
    this.transactions.set(state, {
      state, nonce, verifier, providerId: this.provider.id, issuer: this.provider.issuer,
      clientId: this.provider.clientId, redirectUri: this.provider.redirectUri, expiresAt,
    });
    const url = new URL(this.provider.authorizationEndpoint);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('client_id', this.provider.clientId);
    url.searchParams.set('redirect_uri', this.provider.redirectUri);
    url.searchParams.set('scope', 'openid');
    url.searchParams.set('state', state);
    url.searchParams.set('nonce', nonce);
    url.searchParams.set('code_challenge', codeChallenge(verifier));
    url.searchParams.set('code_challenge_method', 'S256');
    return { url: url.toString(), state, expiresAt };
  }

  consumeAuthorizationCallback(callback: OidcAuthorizationCallback): { readonly code: string; readonly verifier: string; readonly nonce: string; readonly issuer: string; readonly clientId: string } {
    this.assertEnabled();
    if (!callback.code || !callback.state) throw new OidcSecurityError('invalid_callback', 'OIDC callback must contain code and state.');
    if (callback.redirectUri !== this.provider.redirectUri) throw new OidcSecurityError('redirect_uri_mismatch', 'OIDC redirect URI does not match exactly.');
    const transaction = this.transactions.get(callback.state);
    this.transactions.delete(callback.state);
    if (!transaction) throw new OidcSecurityError('invalid_state', 'OIDC state is missing, expired, or already consumed.');
    if (transaction.expiresAt <= this.now()) throw new OidcSecurityError('expired_transaction', 'OIDC authorization transaction expired.');
    if (transaction.redirectUri !== callback.redirectUri || transaction.providerId !== this.provider.id) {
      throw new OidcSecurityError('transaction_mismatch', 'OIDC transaction does not belong to this provider or redirect URI.');
    }
    return { code: callback.code, verifier: transaction.verifier, nonce: transaction.nonce, issuer: transaction.issuer, clientId: transaction.clientId };
  }

  private assertEnabled(): void {
    if (!this.provider.enabled) throw new OidcProviderDisabledError();
  }

  private removeExpired(): void {
    const currentTime = this.now();
    for (const [state, transaction] of this.transactions) if (transaction.expiresAt <= currentTime) this.transactions.delete(state);
  }
}

export function validateOidcClaims(
  claims: unknown,
  expected: { readonly issuer: string; readonly clientId: string; readonly nonce: string; readonly now?: number; readonly clockSkewSeconds?: number },
): OidcValidatedClaims {
  if (!isRecord(claims)) throw new OidcSecurityError('invalid_claims', 'OIDC claims must be an object.');
  const issuer = claims.iss;
  const subject = claims.sub;
  const audience = claims.aud;
  const nonce = claims.nonce;
  const issuedAt = claims.iat;
  const expiresAt = claims.exp;
  const now = Math.floor((expected.now ?? Date.now()) / 1_000);
  const skew = expected.clockSkewSeconds ?? OIDC_CLOCK_SKEW_SECONDS;
  if (issuer !== expected.issuer || typeof issuer !== 'string') throw new OidcSecurityError('issuer_mismatch', 'OIDC issuer claim mismatch.');
  if (typeof subject !== 'string' || subject.length === 0) throw new OidcSecurityError('invalid_subject', 'OIDC subject claim is invalid.');
  const audiences = typeof audience === 'string' ? [audience] : Array.isArray(audience) && audience.every(item => typeof item === 'string') ? audience : [];
  if (!audiences.includes(expected.clientId)) throw new OidcSecurityError('audience_mismatch', 'OIDC audience claim mismatch.');
  if (audiences.length > 1 && claims.azp !== expected.clientId) throw new OidcSecurityError('authorized_party_mismatch', 'OIDC azp claim is required for multiple audiences.');
  if (nonce !== expected.nonce || typeof nonce !== 'string') throw new OidcSecurityError('nonce_mismatch', 'OIDC nonce claim mismatch.');
  if (!isFiniteInteger(issuedAt) || issuedAt > now + skew || issuedAt < now - skew) throw new OidcSecurityError('iat_invalid', 'OIDC iat claim is outside the accepted clock window.');
  if (!isFiniteInteger(expiresAt) || expiresAt <= now - skew) throw new OidcSecurityError('exp_invalid', 'OIDC exp claim is missing or expired.');
  return claims as OidcValidatedClaims;
}

export function mapOidcClaims(claims: OidcValidatedClaims, mapping: OidcClaimMapping): OidcMappedClaims {
  const groupsClaim = mapping.groupsClaim ?? 'groups';
  const rawGroups = claims[groupsClaim];
  const groups = Array.isArray(rawGroups) && rawGroups.every(group => typeof group === 'string') ? [...new Set(rawGroups)] : [];
  const roles = new Set<OidcRole>();
  const tenantIds = new Set<string>();
  for (const group of groups) {
    for (const role of mapping.roleByGroup[group] ?? []) roles.add(role);
    for (const tenantId of mapping.tenantByGroup[group] ?? []) tenantIds.add(tenantId);
  }
  return {
    subject: claims.sub,
    username: readOptionalString(claims, mapping.usernameClaim),
    displayName: readOptionalString(claims, mapping.displayNameClaim),
    groups,
    roles: [...roles],
    tenantIds: [...tenantIds],
  };
}

export function generatePkceVerifier(): string { return randomToken(32); }

function randomToken(size = 32): string { return randomBytes(size).toString('base64url'); }
function codeChallenge(verifier: string): string { return createHash('sha256').update(verifier, 'ascii').digest('base64url'); }
function assertAbsoluteUrl(value: string): void { try { const url = new URL(value); if (url.protocol !== 'https:') throw new Error(); } catch { throw new TypeError('OIDC endpoint must be an absolute HTTPS URL.'); } }
function assertExactRedirectUri(value: string): void { try { const url = new URL(value); if (url.protocol !== 'https:' || url.username || url.password || url.hash) throw new Error(); } catch { throw new TypeError('OIDC redirect URI must be an exact absolute HTTPS URI without credentials or fragments.'); } }
function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value); }
function isFiniteInteger(value: unknown): value is number { return typeof value === 'number' && Number.isSafeInteger(value); }
function readOptionalString(claims: Record<string, unknown>, claimName: string | undefined): string | undefined { const value = claimName ? claims[claimName] : undefined; return typeof value === 'string' && value.length > 0 ? value : undefined; }
