// @vitest-environment jsdom
import type { EngineAPI } from '@mibbeacon/core/api';
import { ThemedSwitch, ThemeProvider } from '@mibbeacon/ui';
import { act, useState, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ActionRegistry } from './action-registry';
import { ActionRegistryProvider } from './action-registry-react';
import { EngineProvider } from './engine-context';
import { ResponsiveLayoutProvider } from './responsive-context';
import { AgentsScreen } from './screens/AgentsScreen';
import { BrowseScreen } from './screens/BrowseScreen';
import { LiveMibsScreen } from './screens/LiveMibsScreen';
import { MibsScreen } from './screens/MibsScreen';
import { MibWorkspaceScreen } from './screens/MibWorkspaceScreen';
import { QueryScreen } from './screens/QueryScreen';
import { ToolsScreen } from './screens/ToolsScreen';
import { TrapsScreen } from './screens/TrapsScreen';
import { useAppStore } from './store';

// The native SVG package ships Flow sources the test runner cannot parse.
vi.mock('react-native-svg', () => {
  const Shape = () => null;
  return {
    default: Shape,
    Circle: Shape,
    ClipPath: Shape,
    Defs: Shape,
    G: Shape,
    Line: Shape,
    Path: Shape,
    Polyline: Shape,
    Rect: Shape,
    Text: Shape,
    SvgXml: Shape,
  };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** Lists resolve empty and every other engine call resolves to nothing. */
function fake(path = ''): never {
  const members = new Map<PropertyKey, unknown>();
  return new Proxy(function () {}, {
    get: (_target, key) => {
      if (key === 'then') return undefined;
      if (!members.has(key)) members.set(key, fake(path ? `${path}.${String(key)}` : String(key)));
      return members.get(key);
    },
    apply: () => {
      if (/(^|\.)(subscribe|on[A-Z]\w*)$/.test(path)) return () => undefined;
      const list = /\.(list|query|history|tree|sessions|events|series|watches|search|modules)$/;
      return Promise.resolve(list.test(path) ? [] : undefined);
    },
  }) as never;
}

const engine = fake() as EngineAPI;
let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  window.matchMedia ??= () =>
    ({ matches: false, addEventListener() {}, removeEventListener() {} }) as never;
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  const stored = new Map<string, string>();
  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => stored.set(key, value),
      removeItem: (key: string) => stored.delete(key),
    },
  });
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  document.documentElement.dir = '';
  Reflect.deleteProperty(document.documentElement, 'clientWidth');
  window.dispatchEvent(new Event('resize'));
  useAppStore.setState({ tableView: null, running: null, queryError: null, results: [] });
});

function Frame({ children }: { children: ReactNode }) {
  const [registry] = useState(() => new ActionRegistry());
  return (
    <ThemeProvider mode="dark" density="comfortable">
      <ResponsiveLayoutProvider>
        <EngineProvider engine={engine}>
          <ActionRegistryProvider registry={registry} platform="web">
            {children}
          </ActionRegistryProvider>
        </EngineProvider>
      </ResponsiveLayoutProvider>
    </ThemeProvider>
  );
}

async function render(node: ReactNode): Promise<string> {
  await act(async () => root.render(<Frame>{node}</Frame>));
  await act(async () => new Promise((resolve) => setTimeout(resolve, 20)));
  const labels = [...host.querySelectorAll('[aria-label], [placeholder]')].map(
    (element) => element.getAttribute('aria-label') ?? element.getAttribute('placeholder'),
  );
  return [host.textContent, ...labels].join('\n');
}

describe('every workspace renders its main content', () => {
  it.each<[string, ReactNode, string[]]>([
    ['Browse', <BrowseScreen info={null} unified />, ['Browse']],
    ['MIB Workspace', <MibWorkspaceScreen />, ['New blank document', 'Upload MIB']],
    ['MIBs', <MibsScreen />, ['Import MIBs', 'Loaded modules']],
    [
      'Live MIBs',
      <LiveMibsScreen
        info={null}
        createProfileRequest={0}
        onCreateProfileRequestHandled={() => undefined}
      />,
      ['Live MIBs'],
    ],
    ['Query', <QueryScreen info={null} />, ['Run Get', 'Results']],
    ['Agents', <AgentsScreen info={null} />, ['New profile']],
    ['Traps', <TrapsScreen info={null} />, ['Inbox', 'Rules']],
    ['Tools', <ToolsScreen info={null} />, ['Graphs', 'Watches', 'Add series']],
  ])('%s', async (_name, screen, expected) => {
    const text = await render(screen);
    expect(text.length).toBeGreaterThan(40);
    for (const fragment of expected) expect(text).toContain(fragment);
  });

  it('puts every tool in the phone strip, without a menu for the rest', async () => {
    await render(<ToolsScreen info={null} />);
    const tabs = [...host.querySelectorAll('[role="tab"]')].map((tab) => tab.textContent);
    expect(tabs).toEqual([
      'Graphs',
      'Watches',
      'Discovery',
      'Compare',
      'Ports',
      'Switch map',
      'Cisco snapshot',
      'Ping / trace',
      'Exports',
    ]);
    expect(host.querySelector('[data-testid="tools-index"]')).toBeNull();
    const ping = [...host.querySelectorAll<HTMLElement>('[role="tab"]')][7]!;
    await act(async () => ping.click());
    expect(ping.getAttribute('aria-selected')).toBe('true');
  });

  it('lists the tools beside the open one on a wide page', async () => {
    Object.defineProperty(document.documentElement, 'clientWidth', {
      configurable: true,
      value: 820,
    });
    window.dispatchEvent(new Event('resize'));
    await render(<ToolsScreen info={null} />);
    expect(host.querySelectorAll('[role="tab"]')).toHaveLength(0);
    const rows = [
      ...host.querySelectorAll<HTMLElement>(
        '[role="navigation"][aria-label="Choose a tool"] button',
      ),
    ];
    expect(rows).toHaveLength(9);
    const detail = host.querySelector<HTMLElement>('[data-testid="tools-detail"]')!;
    detail.scrollTop = 300;
    await act(async () => rows[8]!.click());
    expect(rows[8]!.getAttribute('aria-current')).toBe('page');
    // The next tool opens at its top, not where the previous one was left.
    expect(detail.scrollTop).toBe(0);
    expect(host.querySelector('[aria-level="2"], h2')?.textContent).toBe('Exports');
  });

  it('shows the table view fetching and then its empty result', async () => {
    const tableView = {
      entryOid: '1.3.6.1.2.1.2.2.1',
      name: 'ifEntry',
      columns: [{ oid: '1.3.6.1.2.1.2.2.1.1', name: 'ifIndex' }],
      indexes: [],
      selectedColumnOids: ['1.3.6.1.2.1.2.2.1.1'],
      rotate: false,
      pollMs: 0,
    };
    useAppStore.setState({ tableView: { ...tableView, fetch: { phase: 'starting', request: 1 } } });
    expect(await render(<QueryScreen info={null} />)).toContain('Fetching table rows');
    await act(async () =>
      useAppStore.setState({
        tableView: { ...tableView, fetch: { phase: 'started', request: 1 } },
      }),
    );
    expect(host.textContent).toContain('returned no rows');
    await act(async () =>
      useAppStore.setState({
        tableView: { ...tableView, fetch: { phase: 'uncertain', request: 1 } },
      }),
    );
    expect(host.textContent).toContain('did not confirm the fetch');
  });

  it('declares the direction around a switch in a right to left layout', async () => {
    document.documentElement.dir = 'rtl';
    await render(<ThemedSwitch value onValueChange={() => undefined} />);
    expect(host.querySelector('[dir="rtl"] input[role="switch"]')).not.toBeNull();
  });
});
