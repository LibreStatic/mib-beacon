// @vitest-environment jsdom
import {
  Chip,
  DEFAULT_DARK_THEME_ID,
  Dialog,
  MotionProvider,
  SegmentedControl,
  ThemeProvider,
  useModalAnimation,
  useMotionResolution,
} from '@mibbeacon/ui';
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ThemeRecoveryBoundary } from './components/ThemeRecoveryBoundary';
import { catalogFallbackActions } from './keyboard-action-catalog';
import { settingsSectionFor } from './settings-target';
import { configureThemeStorage, useAppStore } from './store';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLDivElement | null = null;
async function mount(node: ReactNode) {
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  await act(async () =>
    root!.render(
      <ThemeProvider mode="dark" density="comfortable">
        {node}
      </ThemeProvider>,
    ),
  );
}
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
});

describe('accessible state in the web DOM', () => {
  it('emits ARIA state from the shared controls and marks selection without color', async () => {
    await mount(
      <>
        <Chip label="v2c" active />
        <SegmentedControl
          label="Density"
          value="auto"
          options={[
            { value: 'auto', label: 'Auto' },
            { value: 'compact', label: 'Compact' },
          ]}
          onChange={() => undefined}
        />
      </>,
    );
    const chip = document.querySelector('[aria-label="v2c"]')!;
    expect(chip.getAttribute('aria-pressed')).toBe('true');
    expect(chip.textContent).toBe('v2c');
    const radios = [...document.querySelectorAll('[role="radio"]')];
    expect(radios.map((radio) => radio.getAttribute('aria-checked'))).toEqual(['true', 'false']);
    expect(document.querySelector('[role="radiogroup"]')?.getAttribute('aria-label')).toBe(
      'Density',
    );
  });

  it('closes only the dialog on top with Escape', async () => {
    const closeOuter = vi.fn();
    const closeInner = vi.fn();
    const dialogs = (inner: boolean) => (
      <>
        <Dialog visible title="Operation" onRequestClose={closeOuter}>
          {null}
        </Dialog>
        <Dialog visible={inner} title="Confirm Set" onRequestClose={closeInner}>
          {null}
        </Dialog>
      </>
    );
    const escape = () =>
      act(async () => {
        document.body.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
        );
      });
    const render = (inner: boolean) =>
      act(async () =>
        root!.render(
          <ThemeProvider mode="dark" density="comfortable">
            {dialogs(inner)}
          </ThemeProvider>,
        ),
      );
    await mount(dialogs(false));
    await render(true);
    await escape();
    expect(closeInner).toHaveBeenCalledTimes(1);
    expect(closeOuter).not.toHaveBeenCalled();
    await render(false);
    await escape();
    expect(closeOuter).toHaveBeenCalledTimes(1);
  });

  it('does not let Close dismiss a busy dialog', async () => {
    const close = vi.fn();
    await mount(
      <Dialog visible dismissable={false} title="Saving" onRequestClose={close}>
        {null}
      </Dialog>,
    );
    const button = [...document.querySelectorAll<HTMLElement>('[role="button"]')].find(
      (element) => element.getAttribute('aria-label') === 'Close',
    )!;
    expect(button.getAttribute('aria-disabled')).toBe('true');
    await act(async () => button.click());
    expect(close).not.toHaveBeenCalled();
  });
});

describe('app motion preference', () => {
  it('reaches shared components and direct modals through context', async () => {
    function Probe() {
      return (
        <span data-testid="probe">
          {useMotionResolution()} {useModalAnimation('fade')}
        </span>
      );
    }
    await mount(
      <MotionProvider resolution="reduce">
        <Probe />
      </MotionProvider>,
    );
    expect(document.querySelector('[data-testid="probe"]')?.textContent).toBe('reduce none');
  });
});

describe('preference writes', () => {
  it('reports a failed write instead of implying it was saved', async () => {
    await configureThemeStorage({
      getItem: async () => null,
      setItem: async () => {
        throw new Error('disk full');
      },
    });
    useAppStore.getState().setDensityMode('compact');
    await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
    expect(useAppStore.getState().preferenceSaveError).toBe('disk full');
  });
});

describe('theme recovery', () => {
  it('returns to the bundled themes when a custom selection cannot render', async () => {
    useAppStore.setState({ darkThemeId: 'imported-broken' });
    function Screen() {
      if (useAppStore((state) => state.darkThemeId) !== DEFAULT_DARK_THEME_ID)
        throw new Error('theme cannot render');
      return <span>workbench</span>;
    }
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await mount(
      <ThemeRecoveryBoundary>
        <Screen />
      </ThemeRecoveryBoundary>,
    );
    quiet.mockRestore();
    expect(host!.textContent).toBe('workbench');
  });
});

describe('navigation actions', () => {
  it('labels off-route commands plainly and asks for them to run after navigating', () => {
    const navigate = vi.fn();
    const followThrough = vi.fn();
    const action = catalogFallbackActions(navigate, undefined, followThrough).find(
      ({ id }) => id === 'tools:start-ports',
    )!;
    expect(action.label).toBe('Tools: Start ports');
    action.execute();
    expect(followThrough).toHaveBeenCalledWith('tools:start-ports');
  });

  it('resolves capability gates to an existing Settings category', () => {
    expect(settingsSectionFor('privacy')).toBe('privacy');
    expect(settingsSectionFor('security')).toBe('runtime');
  });
});
