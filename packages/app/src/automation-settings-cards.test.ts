import { act, createElement } from 'react';
import { createRoot, type TestInstance } from 'test-renderer';
import { describe, expect, it, vi } from 'vitest';
import type { AutomationRun, EngineAPI } from '@mibbeacon/core/client';

vi.mock('react-native', () => ({
  Platform: { OS: 'web' },
  ScrollView: 'ScrollView',
  Share: { share: vi.fn() },
  StyleSheet: { create: <T>(styles: T) => styles, hairlineWidth: 1 },
  View: 'View',
}));

vi.mock('@mibbeacon/ui', () => ({
  a11yState: (state: object) => ({ accessibilityState: state }),
  useMotionResolution: () => 'full',
  useModalAnimation: (animation: string) => animation,
  Button: 'Button',
  Card: 'Card',
  Chip: 'Chip',
  Field: 'Field',
  FocusScrollView: 'FocusScrollView',
  Label: 'Label',
  Mono: 'Mono',
  Row: 'Row',
  Select: 'Select',
  SectionTitle: 'SectionTitle',
  Text: 'Text',
  ThemedSwitch: 'ThemedSwitch',
  useTheme: () => ({
    border: '#667085',
    text: '#ffffff',
    textDim: '#cccccc',
    components: { divider: '#667085' },
  }),
}));

const engine = vi.hoisted(() => ({ current: null as unknown }));
vi.mock('./engine-context', () => ({ useEngine: () => engine.current }));

import { AutomationSettingsCards } from './components/AutomationSettingsCards';
import { useAutomationUiCommands } from './automation-ui-commands';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const failedRun = {
  id: 'run-1',
  state: 'failed',
  actionKind: 'email',
  attempt: 3,
  createdAt: 0,
  nextAttemptAt: 0,
  errorCode: 'SMTP_REJECTED',
  errorMessage: 'mailbox unavailable',
  trigger: { kind: 'trap-rule', trapId: 't', ruleId: 'r' },
} as AutomationRun;

function fakeEngine() {
  const unavailable = { state: 'unavailable', reason: 'no' };
  const retry = vi.fn().mockResolvedValue(failedRun);
  const remove = vi.fn().mockResolvedValue(undefined);
  const api = {
    automation: {
      profiles: {
        list: async () => [
          { id: 'p1', kind: 'smtp', name: 'Ops', enabled: true, config: { host: 'h' } },
        ],
        remove,
      },
      settings: { get: async () => ({ rateLimitPerMinute: 10, retentionDays: 30 }) },
      runs: { list: async () => [failedRun], retry },
    },
    system: {
      info: async () => ({
        capabilities: { commandDirect: unavailable, commandShell: unavailable },
      }),
    },
    events: { subscribe: () => () => undefined },
  };
  return { api: api as unknown as EngineAPI, retry, remove };
}

const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
const buttons = (root: TestInstance, title: string) =>
  root.queryAll((node) => node.type === 'Button' && node.props.title === title);
const texts = (root: TestInstance) =>
  root
    .queryAll((node) => node.type === 'Label')
    .map((node) => node.children.filter((child) => typeof child === 'string').join(''));

describe('automation settings', () => {
  it('shows why a run failed and retries it only after confirmation', async () => {
    const { api, retry } = fakeEngine();
    engine.current = api;
    const renderer = createRoot();
    act(() => renderer.render(createElement(AutomationSettingsCards)));
    await settle();
    expect(texts(renderer.container).join('\n')).toContain('mailbox unavailable');

    // The Command Palette asks for the same confirmation as the button.
    act(() => useAutomationUiCommands.getState().request('retry-run'));
    await settle();
    expect(retry).not.toHaveBeenCalled();
    await act(async () => buttons(renderer.container, 'Confirm')[0]!.props.onPress());
    await settle();
    expect(retry).toHaveBeenCalledWith('run-1');
    act(() => renderer.unmount());
  });

  it('deletes a profile only after confirmation', async () => {
    const { api, remove } = fakeEngine();
    engine.current = api;
    const renderer = createRoot();
    act(() => renderer.render(createElement(AutomationSettingsCards)));
    await settle();
    act(() => buttons(renderer.container, 'Delete')[0]!.props.onPress());
    expect(remove).not.toHaveBeenCalled();
    await act(async () => buttons(renderer.container, 'Confirm')[0]!.props.onPress());
    expect(remove).toHaveBeenCalledWith('p1');
    act(() => renderer.unmount());
  });
});
