// @vitest-environment jsdom
import type { EngineAPI } from '@mibbeacon/core/api';
import { ThemeProvider } from '@mibbeacon/ui';
import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { ActionRegistry } from './action-registry';
import { ActionRegistryProvider, useActionRegistrySnapshot } from './action-registry-react';
import { MibPackManager } from './components/MibPackManager';
import { RegisteredResolverActions } from './components/RegisteredResolverActions';
import { ResolverHealthDashboard } from './components/ResolverHealthDashboard';
import { ResolverSourceBrowser } from './components/ResolverSourceBrowser';
import { EngineProvider } from './engine-context';
import { useResolverUiCommands } from './resolver-ui-commands';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SOURCE = { id: 'dav', name: 'Lab WebDAV', kind: 'webdav', enabled: true, priority: 1 };

const engine = {
  resolver: {
    health: {
      summary: async () => [],
      schedule: async () => ({ enabled: false, intervalMs: 3_600_000, concurrency: 1 }),
    },
    packs: {
      publishers: async () => [],
      list: async () => [],
      settings: async () => ({ quotaMb: 100, autoUpdate: false }),
    },
    sources: { browse: () => new Promise(() => undefined) },
  },
} as unknown as EngineAPI;

let renders = 0;

/** Re-renders on every registry change and hands the panels new identities, like Settings did. */
function Panels() {
  useActionRegistrySnapshot();
  renders += 1;
  if (renders > 60) throw new Error('resolver panels are re-rendering without end');
  const sources = [SOURCE].filter((source) => source.enabled) as never;
  return (
    <>
      <ResolverSourceBrowser sources={sources} testModule="IF-MIB" onConfigureSources={() => {}} />
      <ResolverHealthDashboard
        sources={sources}
        onConfigureSources={() => {}}
        onOpenPrivacy={() => {}}
      />
      <MibPackManager />
    </>
  );
}

function Harness() {
  const [registry] = useState(() => new ActionRegistry());
  return (
    <ThemeProvider mode="dark" density="comfortable">
      <EngineProvider engine={engine}>
        <ActionRegistryProvider registry={registry} platform="web">
          <RegisteredResolverActions />
          <Panels />
        </ActionRegistryProvider>
      </EngineProvider>
    </ThemeProvider>
  );
}

const host = document.createElement('div');
afterEach(() => {
  host.remove();
  renders = 0;
});

describe('resolver panel command publication', () => {
  it('settles when the panels and the command registry are mounted together', async () => {
    document.body.appendChild(host);
    const root = createRoot(host);
    await act(async () => root.render(<Harness />));
    await act(async () => new Promise((resolve) => setTimeout(resolve, 50)));

    expect(useResolverUiCommands.getState().health?.sourceName).toBe('Lab WebDAV');
    expect(useResolverUiCommands.getState().browser?.sourceId).toBe('dav');
    expect(useResolverUiCommands.getState().packs).not.toBeNull();
    const settled = renders;
    await act(async () => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(renders).toBe(settled);

    act(() => root.unmount());
    expect(useResolverUiCommands.getState().health).toBeNull();
  });
});
