// @vitest-environment jsdom
import type { EngineAPI } from '@mibbeacon/core/api';
import { ThemeProvider } from '@mibbeacon/ui';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import { EngineProvider } from './engine-context';
import { SourceEditorBody } from './screens/settings/shared';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const engine = { resolver: { sources: {} } } as unknown as EngineAPI;

describe('source editor capability gate', () => {
  it.each(['sftp', 'webdav'] as const)(
    'explains why a %s source cannot be saved and links to the setting',
    async (kind) => {
      const onOpenSettings = vi.fn();
      const unavailable = {
        state: 'requires-configuration' as const,
        reason: 'No secret store on this host.',
        settingsTarget: 'sources',
      };
      const element = document.createElement('div');
      const root = createRoot(element);
      await act(async () =>
        root.render(
          <ThemeProvider mode="dark" density="comfortable">
            <EngineProvider engine={engine}>
              <SourceEditorBody
                source={
                  {
                    id: 'a',
                    name: 'A',
                    kind,
                    priority: 1,
                    enabled: true,
                    host: 'h',
                    port: 22,
                    root: '/',
                    baseUrl: 'https://h/',
                    pathTemplate: '/@mib@',
                    username: 'u',
                    auth: { authKind: 'none' },
                  } as never
                }
                onClose={() => undefined}
                capabilities={{ resolverSsh: unavailable, resolverWebDav: unavailable } as never}
                onOpenSettings={onOpenSettings}
              />
            </EngineProvider>
          </ThemeProvider>,
        ),
      );
      expect(element.textContent).toContain('No secret store on this host.');
      const button = (name: string) =>
        [...element.querySelectorAll<HTMLElement>('[role="button"]')].find(
          (candidate) => candidate.textContent === name,
        )!;
      expect(button('Save source').getAttribute('aria-disabled')).toBe('true');
      await act(async () => button('Open Settings').click());
      expect(onOpenSettings).toHaveBeenCalledWith('sources');
      act(() => root.unmount());
    },
  );
});
