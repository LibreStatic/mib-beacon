import { act, createElement } from 'react';
import { createRoot, type TestInstance } from 'test-renderer';
import { describe, expect, it, vi } from 'vitest';
import type { AutomationAction } from '@mibbeacon/core/client';

vi.mock('react-native', () => ({
  ActivityIndicator: 'ActivityIndicator',
  Pressable: 'Pressable',
  ScrollView: 'ScrollView',
  StyleSheet: { create: <T>(styles: T) => styles },
  Switch: 'Switch',
  TextInput: 'TextInput',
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
  Label: 'Label',
  Mono: 'Mono',
  Row: 'Row',
  SectionTitle: 'SectionTitle',
  Text: 'Text',
  ThemedSwitch: 'ThemedSwitch',
  useTheme: () => ({
    border: '#667085',
    components: { divider: '#344054' },
    error: '#ff6677',
    text: '#ffffff',
  }),
}));

import { AutomationActionEditor } from './components/AutomationActionEditor';
import { AutomationTemplatePreview } from './components/AutomationTemplatePreview';
import { actionDefaults } from './automation/action-draft';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

function buttonLabels(root: TestInstance): string[] {
  return root.queryAll((node) => node.type === 'Button').map((node) => node.props.title as string);
}

function fieldCount(root: TestInstance): number {
  return root.queryAll((node) => node.type === 'Field').length;
}

describe('automation action editor', () => {
  it('keeps ordered cards reachable in a scroll region and exposes add/reorder/collapse controls', () => {
    const onChange = vi.fn();
    const renderer = createRoot();
    act(() => {
      renderer.render(
        createElement(AutomationActionEditor, {
          actions: [actionDefaults('notify', 'notify-1'), actionDefaults('sound', 'sound-1')],
          onChange,
          createActionId: (kind: string, index: number) => `created-${kind}-${index}`,
        }),
      );
    });
    const scroll = renderer.container.queryAll(
      (node) =>
        node.type === 'ScrollView' && node.props.nativeID === 'automation-action-editor-scroll',
    )[0]!;
    expect(scroll.props.keyboardShouldPersistTaps).toBe('handled');
    expect(scroll.props.showsVerticalScrollIndicator).toBe(true);
    expect(buttonLabels(renderer.container)).toEqual(
      expect.arrayContaining([
        'Add Notification',
        'Add Shell script',
        'Move up',
        'Move down',
        'Collapse',
        'Remove',
      ]),
    );

    const moveDown = renderer.container.queryAll(
      (node) => node.type === 'Button' && node.props.title === 'Move down',
    )[0]!;
    act(() => moveDown.props.onPress());
    expect(onChange).toHaveBeenCalledWith([
      expect.objectContaining({ id: 'sound-1' }),
      expect.objectContaining({ id: 'notify-1' }),
    ]);

    const beforeCollapse = fieldCount(renderer.container);
    const collapse = renderer.container.queryAll(
      (node) => node.type === 'Button' && node.props.title === 'Collapse',
    )[0]!;
    act(() => collapse.props.onPress());
    expect(fieldCount(renderer.container)).toBeLessThan(beforeCollapse);
    act(() => renderer.unmount());
  });

  it('creates and auto-selects a profile in context without exposing profile secrets', async () => {
    const onChange = vi.fn();
    const createProfile = vi.fn(async () => ({
      id: 'smtp-created',
      name: 'Operations SMTP',
      kind: 'smtp' as const,
      credentialRequired: true,
    }));
    const action = actionDefaults('email', 'email-1');
    const renderer = createRoot();
    act(() => {
      renderer.render(
        createElement(AutomationActionEditor, {
          actions: [action],
          onChange,
          onCreateProfile: createProfile,
          profiles: [{ id: 'smtp-old', name: 'Old SMTP', kind: 'smtp', credentialRequired: true }],
        }),
      );
    });
    const createButton = renderer.container.queryAll(
      (node) => node.type === 'Button' && node.props.title === 'Create SMTP profile',
    )[0]!;
    await act(async () => createButton.props.onPress());
    expect(createProfile).toHaveBeenCalledWith('smtp');
    expect(onChange).toHaveBeenCalledWith([
      expect.objectContaining({ id: 'email-1', profileId: 'smtp-created' }),
    ]);
    expect(
      renderer.container.queryAll(
        (node) => node.type === 'TextInput' && node.props.value === 'smtp-created',
      ),
    ).toHaveLength(0);
    act(() => renderer.unmount());
  });

  it('shows capability gates beside editable fields and requires confirmation for risky tests', async () => {
    const onChange = vi.fn();
    const onTest = vi.fn(async () => undefined);
    const confirm = vi.fn(async () => false);
    const renderer = createRoot();
    const action = actionDefaults('email', 'email-1');
    act(() => {
      renderer.render(
        createElement(AutomationActionEditor, {
          actions: [action],
          onChange,
          onTestAction: onTest,
          confirmTestAction: confirm,
          capabilities: {
            smtp: {
              state: 'unavailable',
              reason: 'SMTP is appliance-only.',
              alternative: 'Use an appliance.',
            },
          },
        }),
      );
    });
    expect(
      renderer.container.queryAll(
        (node) => node.type === 'View' && node.props.accessibilityRole === 'alert',
      ),
    ).not.toHaveLength(0);
    const testButton = renderer.container.queryAll(
      (node) => node.type === 'Button' && node.props.title === 'Manual test',
    )[0]!;
    await act(async () => testButton.props.onPress());
    expect(confirm).toHaveBeenCalledWith(action);
    expect(onTest).not.toHaveBeenCalled();
    act(() => renderer.unmount());
  });

  it('uses the authoritative preview renderer with a synthetic trigger and ignores stale previews', async () => {
    const action = actionDefaults('notify', 'notify-1');
    const preview = vi.fn(async (template: string, context: Record<string, unknown>) => ({
      rendered: `${template}:${(context.trap as Record<string, unknown>).name}`,
      fields: ['trap.name'],
    }));
    const onResult = vi.fn();
    const renderer = createRoot();
    act(() => {
      renderer.render(
        createElement(AutomationTemplatePreview, {
          action,
          previewTemplate: preview,
          onResult,
        }),
      );
    });
    const previewButton = renderer.container.queryAll(
      (node) => node.type === 'Button' && node.props.title === 'Preview action',
    )[0]!;
    await act(async () => previewButton.props.onPress());
    expect(preview).toHaveBeenCalledTimes(2);
    // Only the root of the real trigger exists, so a preview matches what the engine renders.
    expect(preview.mock.calls[0]?.[1]).toMatchObject({ trap: { name: 'Preview trap' } });
    expect(preview.mock.calls[0]?.[1]).not.toHaveProperty('watch');
    expect(onResult).toHaveBeenCalledWith(
      expect.objectContaining({
        actionId: 'notify-1',
        trigger: 'trap',
        values: expect.objectContaining({ title: expect.any(String), body: expect.any(String) }),
      }),
    );
    act(() => renderer.unmount());
  });

  it('lets a second recipient be typed one character at a time', () => {
    let actions: AutomationAction[] = [
      {
        id: 'mail-1',
        kind: 'email',
        enabled: true,
        profileId: 'p1',
        to: ['a@example.test'],
        subjectTemplate: 'x',
        bodyTemplate: 'y',
      },
    ];
    const renderer = createRoot();
    const render = () =>
      renderer.render(
        createElement(AutomationActionEditor, {
          actions,
          onChange: (next: AutomationAction[]) => {
            actions = next;
          },
        }),
      );
    const field = () =>
      renderer.container.queryAll(
        (node) => node.type === 'Field' && String(node.props.label).startsWith('Recipients'),
      )[0]!;
    act(render);
    for (const typed of ['a@example.test,', 'a@example.test, ', 'a@example.test, b']) {
      act(() => field().props.onChangeText(typed));
      act(render);
      expect(field().props.value).toBe(typed);
    }
    expect(actions[0]).toMatchObject({ to: ['a@example.test', 'b'] });
    act(() => renderer.unmount());
  });

  it('keeps test callbacks action-specific and does not change action IDs', () => {
    const actions: AutomationAction[] = [actionDefaults('command', 'command-1')];
    const onChange = vi.fn();
    const renderer = createRoot();
    act(() => {
      renderer.render(
        createElement(AutomationActionEditor, {
          actions,
          onChange,
          createActionId: (kind: AutomationAction['kind'], index: number) => `${kind}-${index}`,
        }),
      );
    });
    const add = renderer.container.queryAll(
      (node) => node.type === 'Button' && node.props.title === 'Add Command',
    )[0]!;
    act(() => add.props.onPress());
    expect(onChange).toHaveBeenCalledWith([
      expect.objectContaining({ id: 'command-1' }),
      expect.objectContaining({ id: 'command-2', kind: 'command' }),
    ]);
    act(() => renderer.unmount());
  });
});
