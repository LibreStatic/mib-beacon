// @vitest-environment jsdom
import type { EngineAPI } from '@mibbeacon/core/api';
import { ThemeProvider } from '@mibbeacon/ui';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ActionRegistry } from './action-registry';
import { ActionRegistryProvider } from './action-registry-react';
import { EngineProvider } from './engine-context';
import { ResponsiveLayoutProvider, ResponsivePage } from './responsive-context';
import { SettingsScreen } from './screens/SettingsScreen';
import { SETTINGS_GROUPS } from './screens/settings/categories';
import { SETTINGS_SECTIONS } from './settings-navigation';
import { configureThemeStorage, useAppStore } from './store';
import { PREFERENCE_CATALOG, type PreferenceCatalogEntry } from './settings-preference-catalog';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const LIVE_SETTINGS = {
  refreshMode: 'adaptive',
  refreshIntervalMs: 5_000,
  staleAfterMs: 15_000,
  pauseWhenHidden: true,
  scanConcurrency: 1,
  maxInstances: 100_000,
  showReadOnly: false,
  writeMode: 'confirm',
  writeDebounceMs: 500,
  verifyWrites: true,
  booleanEditor: 'auto',
  preferFormattedValues: true,
  documentAutoCollapseThreshold: 20,
  managedTransfersEnabled: false,
  maximumUploadBytes: 65_535,
};

/** Any engine call that is not overridden resolves to nothing. */
function fake(overrides: Record<string, unknown>, path = ''): never {
  // Members keep their identity, as a real engine's do; effects depend on it.
  const members = new Map<PropertyKey, unknown>();
  return new Proxy(function () {}, {
    get: (_target, key) => {
      if (key === 'then') return undefined;
      const next = path ? `${path}.${String(key)}` : String(key);
      if (next in overrides) return overrides[next];
      if (!members.has(key)) members.set(key, fake(overrides, next));
      return members.get(key);
    },
    apply: () =>
      /(^|\.)(subscribe|on[A-Z]\w*)$/.test(path) ? () => undefined : Promise.resolve(undefined),
  }) as never;
}

const engine = fake({
  'resolver.settings.get': async () => ({ enabled: true, autoResolve: false }),
  'liveMibs.settings.get': async () => LIVE_SETTINGS,
  'resolver.packs.publishers': async () => [],
  'resolver.packs.list': async () => [],
  'resolver.packs.settings': async () => ({ quotaMb: 100, autoUpdate: false }),
  'resolver.health.summary': async () => [],
}) as EngineAPI;
const host = {
  notifications: {
    label: 'test',
    getPermission: async () => 'granted',
    requestPermission: async () => 'granted',
    show: async () => undefined,
  },
  updates: {
    get: async () => ({ preferences: { automaticChecks: false }, status: { phase: 'idle' } }),
    setAutomaticChecks: async () => null,
    check: async () => null,
    download: async () => null,
    install: async () => undefined,
    onStatus: () => () => undefined,
  },
} as never;

const host_ = document.createElement('div');
let root: Root;
let reserveWidth: (width: number) => void;

function Harness() {
  const [registry] = useState(() => new ActionRegistry());
  const [reserved, setReserved] = useState(0);
  reserveWidth = setReserved;
  return (
    <ThemeProvider mode="dark" density="comfortable">
      <ResponsiveLayoutProvider>
        <EngineProvider engine={engine}>
          <ActionRegistryProvider registry={registry} platform="web">
            <ResponsivePage reservedWidth={reserved}>
              <SettingsScreen
                host={host}
                onBrowseThemes={() => undefined}
                executeAction={async () => true}
              />
            </ResponsivePage>
          </ActionRegistryProvider>
        </EngineProvider>
      </ResponsiveLayoutProvider>
    </ThemeProvider>
  );
}

const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 20)));

async function open(sectionTitle: string) {
  const row = [...host_.querySelectorAll<HTMLElement>('[role="button"]')].find((element) =>
    (element.getAttribute('aria-label') ?? '').startsWith(sectionTitle),
  );
  expect(row, `category row ${sectionTitle}`).toBeDefined();
  await act(async () => row!.click());
  await settle();
}

const TITLES: Record<string, string> = {
  appearance: 'Appearance',
  language: 'Language',
  notifications: 'Notifications',
  layout: 'Layout',
  runtime: 'Runtime and capabilities',
  liveMibs: 'Live MIBs',
  tools: 'Tools and exports',
  sources: 'MIB sources',
  cache: 'Dependency cache',
  privacy: 'Privacy and automation',
  transfer: 'Import and export',
  activity: 'Activity and packet capture',
  updates: 'Updates',
  about: 'About',
};

beforeAll(async () => {
  Object.defineProperty(window, 'innerWidth', { value: 1366, configurable: true });
  Object.defineProperty(document.documentElement, 'clientWidth', { value: 1366 });
  Object.defineProperty(document.documentElement, 'clientHeight', { value: 850 });
  document.body.appendChild(host_);
  root = createRoot(host_);
  await act(async () => root.render(<Harness />));
  await settle();
});
afterAll(() => {
  act(() => root.unmount());
  host_.remove();
});

describe('rendered Settings', () => {
  it('groups every category exactly once', () => {
    const grouped = SETTINGS_GROUPS.flatMap((group) => group.sections);
    expect([...grouped].sort()).toEqual(SETTINGS_SECTIONS.map((section) => section.id).sort());
  });

  it('reaches every settings-backed preference of the catalog in its category', async () => {
    const entries: readonly PreferenceCatalogEntry[] = PREFERENCE_CATALOG;
    const missing: string[] = [];
    for (const entry of entries.filter((item) => item.classification === 'settings-backed')) {
      expect(entry.renderedText, entry.id).toBeTruthy();
      await open(TITLES[entry.settingsSection!]!);
      const detail = host_.querySelector('[data-testid="settings-detail"]')!;
      if (!detail.textContent!.includes(entry.renderedText!)) missing.push(entry.id);
    }
    expect(missing).toEqual([]);
  }, 60_000);

  it('shows one category at a time and exposes selection to assistive technology', async () => {
    await open('Language');
    const detail = host_.querySelector('[data-testid="settings-detail"]')!;
    expect(detail.textContent).not.toContain('Color mode');
    const current = host_.querySelectorAll('[aria-current="page"]');
    expect(current).toHaveLength(1);
    expect(current[0]!.getAttribute('aria-label')).toBe('Language');
    await open('Appearance');
    const checked = [...host_.querySelectorAll('[role="radio"][aria-checked="true"]')];
    expect(checked.map((element) => element.getAttribute('aria-label'))).toEqual(
      expect.arrayContaining(['System']),
    );
  });
});

describe('packet console placement', () => {
  it('changes, saves and restores the placement from Layout', async () => {
    const saved = new Map<string, string>();
    const storage = {
      getItem: (key: string) => saved.get(key) ?? null,
      setItem: (key: string, value: string) => void saved.set(key, value),
    };
    await act(async () => configureThemeStorage(storage));
    await open('Layout');
    const below = [...host_.querySelectorAll<HTMLElement>('[role="radio"]')].find(
      (element) => element.getAttribute('aria-label') === 'Below the page',
    );
    expect(below).toBeDefined();
    await act(async () => below!.click());
    expect(useAppStore.getState().packetConsolePlacement).toBe('bottom');
    expect(below!.getAttribute('aria-checked')).toBe('true');
    expect(saved.get('mibbeacon:packet-console-placement')).toBe('bottom');
    useAppStore.setState({ packetConsolePlacement: 'auto' });
    await act(async () => configureThemeStorage(storage));
    expect(useAppStore.getState().packetConsolePlacement).toBe('bottom');
    await act(async () => useAppStore.getState().setPacketConsolePlacement('auto'));
    await act(async () => configureThemeStorage());
  });
});

describe('Settings beside the packet console', () => {
  it('keeps the visible category mounted when the console takes the width', async () => {
    const container = document.createElement('div');
    const second = createRoot(container);
    await act(async () => second.render(<Harness />));
    await settle();
    const detail = container.querySelector('[data-testid="settings-detail"]');
    expect(detail?.textContent).toContain('Color mode');
    await act(async () => reserveWidth(900));
    expect(container.querySelector('[data-testid="settings-detail"]')).toBe(detail);
    expect(container.querySelector('[aria-label^="Language"]')).toBeNull();
    await act(async () => reserveWidth(0));
    expect(container.querySelector('[data-testid="settings-detail"]')).toBe(detail);
    act(() => second.unmount());
  });
});

describe('preference catalog', () => {
  it('claims every storage key the app writes', () => {
    const source = dirname(fileURLToPath(import.meta.url));
    const files = (directory: string): string[] =>
      readdirSync(directory).flatMap((name) => {
        const path = join(directory, name);
        if (statSync(path).isDirectory()) return files(path);
        return /(?<!\.test)(?<!settings-preference-catalog)\.tsx?$/.test(name) ? [path] : [];
      });
    const written = new Set(
      files(source).flatMap(
        (path) => readFileSync(path, 'utf8').match(/(?<=['`])mibbeacon:(?!\/)[\w:.-]+/g) ?? [],
      ),
    );
    const claimed = (PREFERENCE_CATALOG as readonly PreferenceCatalogEntry[]).flatMap(
      (entry) => entry.storageKeys ?? [],
    );
    const unclaimed = [...written].filter(
      (key) => !claimed.some((known) => known === key || known.startsWith(key)),
    );
    expect(unclaimed).toEqual([]);
  });
});
