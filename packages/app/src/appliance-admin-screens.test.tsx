// @vitest-environment jsdom
/** Mounted tests of the appliance administration, against a recorded API. */
import { ThemeProvider } from '@mibbeacon/ui';
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ADMIN_SECTIONS, adminSections, type AdminSection } from './appliance-admin-state';
import type { ApplianceClient, ApplianceSession } from './appliance-client';
import type { AdminContext } from './screens/appliance-admin/kit';
import { ApplianceAdminScreen } from './screens/ApplianceAdminScreen';
import { ApplianceRoot } from './screens/ApplianceRoot';
import { LoginScreen } from './screens/LoginScreen';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLDivElement | null = null;
async function render(node: ReactNode) {
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  await act(async () =>
    root!.render(
      <ThemeProvider mode="dark" density="comfortable">
        {node}
      </ThemeProvider>,
    ),
  );
  await settle();
}
const settle = () => act(async () => new Promise<void>((resolve) => setTimeout(resolve, 20)));
afterEach(() => {
  act(() => root?.unmount());
  document.body.innerHTML = '';
  window.history.replaceState(null, '', '/');
});

const text = () => document.body.textContent ?? '';
const button = (label: string) =>
  [...document.querySelectorAll<HTMLElement>('[role="button"], button')].find(
    (element) => (element.getAttribute('aria-label') ?? element.textContent) === label,
  );
async function press(label: string) {
  const target = button(label);
  expect(target, `button ${label}`).toBeDefined();
  await act(async () => target!.click());
  await settle();
}
async function type(label: string, value: string) {
  const field = document.querySelector<HTMLInputElement>(`[aria-label="${label}"]`);
  expect(field, `field ${label}`).not.toBeNull();
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  await act(async () => {
    setter.call(field, value);
    field!.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

const session = (applianceAdmin: boolean, role: 'tenant-admin' | 'viewer' = 'tenant-admin') =>
  ({
    identity: {
      id: 'u1',
      username: 'ada',
      displayName: 'Ada',
      kind: 'local',
      applianceAdmin,
    },
    tenants: [{ id: 't1', name: 'Alpha', slug: 'alpha', role }],
    tenantId: 't1',
  }) as unknown as ApplianceSession;

const BACKUP = {
  name: 'mibbeacon-appliance-20261222T101112123Z.mbbak',
  kind: 'full',
  createdAt: '20261222T101112123Z',
  bytes: 2048,
};

/** Every read an administration section performs, answered with one recognisable row. */
const RESPONSES: Record<string, unknown> = {
  getMySecurity: { totpEnabled: false, recoveryCodesRemaining: 0, externalIdentities: [] },
  listSignInProviders: { items: [] },
  listMySessions: { items: [] },
  getStatus: { workers: [], readiness: { status: 'ready', checks: { disk: 'ok' } } },
  getApplianceDiagnostics: {
    schemaVersion: 6,
    activeSessions: 1,
    tenants: { total: 1, enabled: 1 },
    accounts: { total: 1, enabled: 1 },
  },
  listBackups: { backups: [BACKUP], running: false, keep: 7, directory: '/backups' },
  verifyBackup: { name: BACKUP.name, sha256: 'ab', intact: false },
  listOidcProviders: { items: [] },
};
const PAGES: Record<string, unknown[]> = {
  listAllTenants: [{ id: 't1', name: 'Alpha', slug: 'alpha', enabled: true, revision: 1 }],
  listUsers: [
    {
      id: 'u2',
      username: 'grace',
      displayName: 'Grace',
      kind: 'local',
      enabled: true,
      applianceAdmin: false,
      revision: 1,
    },
  ],
  listMembers: [{ identityId: 'u2', username: 'grace', displayName: 'Grace', role: 'viewer' }],
  listServiceAccounts: [],
  listSessions: [],
  listAuditEvents: [],
};

function fakeApi(overrides: Record<string, unknown> = {}) {
  const calls: { operation: string; input: unknown }[] = [];
  const call = vi.fn(async (operation: string, input?: unknown) => {
    calls.push({ operation, input });
    const value = operation in overrides ? overrides[operation] : RESPONSES[operation];
    if (value instanceof Error) throw value;
    return { data: value ?? { items: [] } };
  });
  const pages = vi.fn((operation: string) => {
    calls.push({ operation, input: undefined });
    return (async function* () {
      yield* PAGES[operation] ?? [];
    })();
  });
  return { api: { call, pages } as unknown as ApplianceClient['api'], calls };
}

function context(api: ApplianceClient['api'], who: ApplianceSession): AdminContext {
  return {
    api,
    session: who,
    tenantId: 't1',
    t: (key) => key,
    translate: (key) => key,
    onSessionExpired: vi.fn(),
    refreshSession: async () => {},
    openSection: vi.fn(),
    navigate: vi.fn(),
  };
}

const screen = (
  section: AdminSection,
  api: ApplianceClient['api'],
  who = session(true),
  intent?: { kind: 'create' | 'verify' | 'refresh'; sequence: number },
) => (
  <ApplianceAdminScreen
    context={context(api, who)}
    section={section}
    origin="https://appliance.test"
    onSection={() => {}}
    onClose={() => {}}
    backupIntent={intent}
  />
);

describe('administration sections', () => {
  it.each(ADMIN_SECTIONS)('mounts %s and reads its data through the API', async (section) => {
    const { api, calls } = fakeApi();
    await render(screen(section, api));
    // The security section is a static explanation; every other one loads from the API.
    expect(calls.length > 0).toBe(section !== 'security');
    expect(text()).toContain(section === 'security' ? 'securityText' : section);
    expect(text()).not.toContain('errorUnreachable');
  });

  it('offers a tenant viewer neither appliance sections nor backups', async () => {
    const who = session(false, 'viewer');
    const { api, calls } = fakeApi();
    await render(screen('backups', api, who));
    expect(adminSections({ applianceAdmin: false, tenants: who.tenants })).not.toContain('backups');
    expect(calls.map((entry) => entry.operation)).not.toContain('listBackups');
    expect(text()).toContain('limited');
  });

  it('creates a backup only with an age recipient and reports a checksum mismatch', async () => {
    const { api, calls } = fakeApi({ createBackup: { name: BACKUP.name } });
    await render(screen('backups', api));
    expect(text()).toContain(BACKUP.name);
    expect(text()).toContain('/backups');
    await type('backupRecipient', 'not-a-recipient');
    await press('createBackup');
    expect(calls.map((entry) => entry.operation)).not.toContain('createBackup');
    await type('backupRecipient', 'age1example');
    await press('createBackup');
    expect(calls.find((entry) => entry.operation === 'createBackup')?.input).toEqual({
      body: { recipient: 'age1example' },
    });
    await press('backupVerify');
    expect(text()).toContain('backupDamaged');
    await press('backupShowCopy');
    expect(text()).toContain(`node dist/cli.cjs restore --archive ${BACKUP.name}`);
    expect(text()).toContain('node dist/cli.cjs upgrade');
  });

  it('runs a Command Palette verify once, on the newest archive', async () => {
    const { api, calls } = fakeApi();
    await render(screen('backups', api, session(true), { kind: 'verify', sequence: 1 }));
    expect(calls.filter((entry) => entry.operation === 'verifyBackup')).toEqual([
      { operation: 'verifyBackup', input: { params: { name: BACKUP.name }, body: {} } },
    ]);
  });
});

describe('linked sign-in accounts', () => {
  it('asks for the password before linking', async () => {
    const { api, calls } = fakeApi({
      listSignInProviders: { items: [{ id: 'p1', name: 'Corp' }] },
      linkMyExternalIdentity: { url: 'https://id.test/authorize' },
    });
    await render(screen('account', api));
    await press('link: Corp');
    expect(calls.map((entry) => entry.operation)).not.toContain('linkMyExternalIdentity');
    // The password-change field comes first; the linking one is the last of them.
    const fields = document.querySelectorAll<HTMLInputElement>('[aria-label="currentPassword"]');
    const field = fields[fields.length - 1]!;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    await act(async () => {
      setter.call(field, 'my password');
      field.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await press('link: Corp');
    expect(calls.find((entry) => entry.operation === 'linkMyExternalIdentity')?.input).toEqual({
      body: { providerId: 'p1', password: 'my password' },
    });
  });

  it('lets an administrator remove the link of another account', async () => {
    const { api, calls } = fakeApi({
      listUserExternalIdentities: {
        items: [{ id: 'l1', providerId: 'p1', issuer: 'https://id.test', subject: 'grace-sub' }],
      },
    });
    await render(screen('users', api));
    await press('edit');
    expect(text()).toContain('grace-sub');
    await press('unlink');
    await press('confirm: unlink');
    expect(calls.find((entry) => entry.operation === 'unlinkUserExternalIdentity')?.input).toEqual({
      params: { userId: 'u2', linkId: 'l1' },
    });
  });
});

describe('sign-in through a provider with a local second factor', () => {
  it('asks only for the code and completes the sign-in', async () => {
    window.history.replaceState(null, '', '/?second_factor=1');
    const { api, calls } = fakeApi();
    const signedIn = vi.fn();
    await render(
      <LoginScreen
        client={{ api } as unknown as ApplianceClient}
        setupRequired={false}
        translate={(key) => key}
        onSignedIn={signedIn}
      />,
    );
    expect(document.querySelector('input[type="password"]')).toBeNull();
    await type('appliance.code', '123456');
    await press('appliance.verify');
    expect(calls.find((entry) => entry.operation === 'completeOidcSecondFactor')?.input).toEqual({
      body: { totpCode: '123456' },
    });
    expect(signedIn).toHaveBeenCalled();
    expect(window.location.search).toBe('');
  });
});

describe('the tenant bar', () => {
  async function mountRoot(width: number) {
    Object.defineProperty(document.documentElement, 'clientWidth', {
      configurable: true,
      value: width,
    });
    window.dispatchEvent(new Event('resize'));
    const who = session(true);
    const client = {
      api: fakeApi().api,
      session: async () => who,
      bootstrapRequired: async () => false,
      logout: vi.fn(async () => true),
    } as unknown as ApplianceClient;
    const reload = vi.fn();
    await render(
      <ApplianceRoot
        client={client}
        connect={() => ({ engine: {} as never, close: () => {} })}
        tenantStorage={{ read: () => 't1', write: () => {} }}
        reload={reload}
      >
        <span>workbench</span>
      </ApplianceRoot>,
    );
    // The catalog loads asynchronously.
    await settle();
    return { client, reload };
  }

  it('collapses into the tenant and one menu on a phone', async () => {
    const { client } = await mountRoot(390);
    expect(button('Alpha ▾')).toBeDefined();
    expect(button('Sign out')).toBeUndefined();
    expect(button('New tenant')).toBeUndefined();
    await press('Server menu');
    expect(button('New tenant')).toBeDefined();
    expect(button('Administration')).toBeDefined();
    await press('Sign out');
    expect(client.logout).toHaveBeenCalled();
  });

  it('keeps every action in the bar on a wide screen', async () => {
    await mountRoot(1366);
    expect(button('Server menu')).toBeUndefined();
    for (const label of ['New tenant', 'Administration', 'Sign out'])
      expect(button(label), label).toBeDefined();
  });
});
