/** Browser client for the appliance control plane. Cookie sessions with CSRF protection. */
import { createApplianceApi, type ApplianceApi } from '@mibbeacon/appliance-client';

export interface ApplianceIdentity {
  id: string;
  username: string;
  displayName: string;
  applianceAdmin: boolean;
  /** 'oidc' accounts have no local password or second factor. */
  kind?: 'local' | 'oidc';
}

export interface ApplianceTenant {
  id: string;
  slug: string;
  name: string;
  role?: string;
}

export interface ApplianceSession {
  identity: ApplianceIdentity;
  tenants: ApplianceTenant[];
}

export type ApplianceLoginOutcome =
  | 'ok'
  | 'factor_required'
  | 'invalid_credentials'
  | 'rate_limited'
  | 'unreachable';

export interface ApplianceLoginInput {
  username: string;
  password: string;
  totpCode?: string;
  recoveryCode?: string;
}

export interface ApplianceSetupInput {
  token: string;
  username: string;
  displayName: string;
  password: string;
}

export interface ApplianceClient {
  /** The typed administration API, sharing this browser session. */
  readonly api: ApplianceApi;
  bootstrapRequired(): Promise<boolean>;
  /** Null when there is no valid session. */
  session(): Promise<ApplianceSession | null>;
  login(input: ApplianceLoginInput): Promise<ApplianceLoginOutcome>;
  setup(input: ApplianceSetupInput): Promise<'ok' | 'rejected' | 'unreachable'>;
  createTenant(input: { slug: string; name: string }): Promise<ApplianceTenant | null>;
  logout(): Promise<boolean>;
}

export function csrfFromCookie(cookie: string): string | undefined {
  return cookie
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith('mib_csrf='))
    ?.slice('mib_csrf='.length);
}

/** Login accepts a six digit TOTP code or a longer one-time recovery code. */
export function secondFactor(code: string): { totpCode?: string; recoveryCode?: string } {
  const value = code.trim();
  if (!value) return {};
  return /^[0-9]{6}$/.test(value.replace(/\s/g, ''))
    ? { totpCode: value.replace(/\s/g, '') }
    : { recoveryCode: value };
}

export function tenantSlug(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export function createApplianceClient(options: {
  fetch: typeof fetch;
  cookie: () => string;
}): ApplianceClient {
  const request = (path: string, init?: RequestInit) =>
    options.fetch(path, { credentials: 'same-origin', ...init });
  const post = (path: string, body?: unknown) =>
    request(path, {
      method: 'POST',
      headers: {
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        ...(csrfFromCookie(options.cookie())
          ? { 'x-csrf-token': csrfFromCookie(options.cookie())! }
          : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });

  return {
    api: createApplianceApi({
      fetch: options.fetch,
      auth: { kind: 'cookie', cookie: options.cookie },
    }),
    async bootstrapRequired() {
      const response = await request('/api/v1/setup');
      return response.ok && ((await response.json()) as { bootstrapRequired?: boolean }).bootstrapRequired === true;
    },
    async session() {
      const response = await request('/api/v1/me');
      if (response.status === 401) return null;
      if (!response.ok) throw new Error(`Session request failed with status ${response.status}.`);
      const body = (await response.json()) as Partial<ApplianceSession>;
      return body.identity ? { identity: body.identity, tenants: body.tenants ?? [] } : null;
    },
    async login(input) {
      try {
        const response = await post('/api/v1/auth/login', input);
        if (response.ok) return 'ok';
        if (response.status === 429) return 'rate_limited';
        if (response.status >= 500) return 'unreachable';
        const body = (await response.json().catch(() => ({}))) as { error?: { code?: string } };
        return body.error?.code === 'factor_required' ? 'factor_required' : 'invalid_credentials';
      } catch {
        return 'unreachable';
      }
    },
    async setup(input) {
      try {
        const response = await post('/setup/bootstrap', input);
        return response.status === 201 ? 'ok' : 'rejected';
      } catch {
        return 'unreachable';
      }
    },
    async createTenant(input) {
      try {
        const response = await post('/api/v1/tenants', input);
        if (!response.ok) return null;
        return ((await response.json()) as { tenant: ApplianceTenant }).tenant;
      } catch {
        return null;
      }
    },
    async logout() {
      try {
        return (await post('/api/v1/auth/logout')).ok;
      } catch {
        return false;
      }
    },
  };
}
