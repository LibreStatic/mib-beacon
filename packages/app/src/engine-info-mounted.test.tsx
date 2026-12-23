// @vitest-environment jsdom
import type { EngineAPI } from '@mibbeacon/core/api';
import { ThemeProvider } from '@mibbeacon/ui';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RuntimeSettings } from './screens/settings/sections/RuntimeSettings';
import type { SettingsModel } from './screens/settings/model';
import { createTypedTranslator } from './i18n';
import { ENGINE_INFO_RECONCILE_MS, useEngineInfo } from './use-engine-info';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const capability = { state: 'available' };
const INFO = {
  host: 'web',
  capabilities: new Proxy({}, { get: () => capability }),
} as never;

function Harness({ engine }: { engine: EngineAPI }) {
  const { info, infoStatus, refreshInfo } = useEngineInfo(engine);
  const model = {
    info,
    infoStatus,
    onRetryInfo: refreshInfo,
    scrollToSection: () => undefined,
    translate: createTypedTranslator(),
  } as unknown as SettingsModel;
  return (
    <ThemeProvider mode="dark" density="comfortable">
      <button onClick={refreshInfo}>refresh</button>
      <RuntimeSettings model={model} />
    </ThemeProvider>
  );
}

async function mount(info: () => Promise<unknown>) {
  const element = document.createElement('div');
  document.body.appendChild(element);
  const root = createRoot(element);
  const engine = { system: { info } } as unknown as EngineAPI;
  await act(async () => root.render(<Harness engine={engine} />));
  await act(async () => element.querySelector('button')!.click());
  return { element, root };
}

afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('host information in Settings', () => {
  it('keeps the confirmed value and offers a retry when system.info() is rejected', async () => {
    const info = vi.fn().mockResolvedValueOnce(INFO).mockRejectedValue(new Error('not allowed'));
    const { element, root } = await mount(info);
    expect(element.textContent).toContain('Host: web');
    await act(async () => element.querySelector('button')!.click());
    expect(element.textContent).toContain('could not be refreshed: not allowed');
    expect(element.textContent).toContain('Host: web');
    expect(element.textContent).toContain('Try again');
    act(() => root.unmount());
  });

  it('reports an unknown outcome and asks again until the host answers', async () => {
    vi.useFakeTimers();
    const info = vi.fn().mockRejectedValueOnce(new TypeError('Failed to fetch'));
    info.mockResolvedValue(INFO);
    const { element, root } = await mount(info);
    expect(element.textContent).toContain('The host did not answer: Failed to fetch');
    await act(async () => vi.advanceTimersByTimeAsync(ENGINE_INFO_RECONCILE_MS));
    expect(info).toHaveBeenCalledTimes(2);
    expect(element.textContent).toContain('Host: web');
    expect(element.textContent).not.toContain('did not answer');
    act(() => root.unmount());
  });
});
