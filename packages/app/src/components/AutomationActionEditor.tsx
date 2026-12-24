import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import type { AutomationAction, CapabilityAvailability, EngineAPI } from '@mibbeacon/core/client';
import { Button, Label, Row, SectionTitle } from '@mibbeacon/ui';
import type { CapabilityKey } from '../capabilities';
import {
  actionDefaults,
  actionCapability,
  type ActionDraftSaveState,
  type ActionValidationMessages,
  validateActionIds,
  validateAutomationAction,
} from '../automation/action-draft';
import {
  actionKindLabel,
  AutomationActionCard,
  type AutomationActionAuthorization,
  type AutomationAgentOption,
  type AutomationProfileKind,
  type AutomationProfileOption,
} from './AutomationActionCard';
import { AutomationTemplatePreview } from './AutomationTemplatePreview';
import { useTranslate } from '../i18n/context';
import { translateNow } from '../i18n/runtime';

export interface AutomationActionEditorProps {
  actions: readonly AutomationAction[];
  onChange: (actions: AutomationAction[]) => void;
  disabled?: boolean;
  profiles?: readonly AutomationProfileOption[];
  agents?: readonly AutomationAgentOption[];
  /** What runs these actions; it decides the template fields and action kinds. */
  trigger?: 'trap' | 'watch';
  capabilities?: Partial<Record<CapabilityKey, CapabilityAvailability>>;
  authorization?: Partial<Record<AutomationAction['kind'], AutomationActionAuthorization>>;
  validation?: ActionValidationMessages;
  confirmedActions?: readonly AutomationAction[];
  saveState?: ActionDraftSaveState;
  revision?: number;
  error?: string;
  onReloadConfirmed?: () => void;
  onReapplyDraft?: () => void;
  onCreateProfile?: (
    kind: AutomationProfileKind,
  ) => AutomationProfileOption | null | Promise<AutomationProfileOption | null>;
  onOpenSettings?: (settingsTarget: string) => void;
  previewEngine?: Pick<EngineAPI, 'automation'>;
  previewContext?: Record<string, unknown>;
  previewTemplate?: (
    template: string,
    context: Record<string, unknown>,
  ) => Promise<{ rendered: string; fields: string[] }>;
  confirmTestAction?: (action: AutomationAction) => boolean | Promise<boolean>;
  /** Must enqueue a clearly audited manual test run; the editor never runs an action itself. */
  onTestAction?: (action: AutomationAction) => void | Promise<void>;
  createActionId?: (kind: AutomationAction['kind'], index: number) => string;
}

const ACTION_KINDS: AutomationAction['kind'][] = [
  'notify',
  'sound',
  'email',
  'forward-trap',
  'command',
  'shell',
];

const RISKY_TEST_KINDS = new Set<AutomationAction['kind']>([
  'email',
  'forward-trap',
  'command',
  'shell',
]);

function actionId(kind: AutomationAction['kind'], index: number): string {
  const random = globalThis.crypto?.randomUUID?.();
  return `automation-${kind}-${index + 1}-${random ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`}`;
}

function saveStateLabel(state: ActionDraftSaveState): string {
  switch (state) {
    case 'queued':
      return translateNow('automationUi.saveQueued');
    case 'updating':
      return translateNow('automationUi.savingRevision');
    case 'success':
      return translateNow('automationUi.saved');
    case 'error':
      return translateNow('automationUi.saveRejected');
    case 'uncertain':
      return translateNow('automationUi.saveUnknown');
    case 'conflict':
      return translateNow('automationUi.revisionConflict');
    case 'idle':
      return translateNow('automationUi.draftReady');
  }
}

function move(
  actions: readonly AutomationAction[],
  id: string,
  toIndex: number,
): AutomationAction[] {
  const fromIndex = actions.findIndex((action) => action.id === id);
  if (fromIndex < 0) return actions.map((action) => ({ ...action }));
  const next = actions.map((action) => ({
    ...action,
    ...(action.kind === 'email' ? { to: [...action.to] } : {}),
    ...(action.kind === 'command' || action.kind === 'shell'
      ? { arguments: { ...action.arguments } }
      : {}),
  }));
  const [selected] = next.splice(fromIndex, 1);
  next.splice(Math.max(0, Math.min(toIndex, next.length)), 0, selected!);
  return next;
}

function duplicateIds(actions: readonly AutomationAction[]): Set<string> {
  const counts = new Map<string, number>();
  for (const action of actions) counts.set(action.id, (counts.get(action.id) ?? 0) + 1);
  return new Set([...counts].filter(([, count]) => count > 1).map(([id]) => id));
}

export function AutomationActionEditor({
  actions,
  onChange,
  disabled = false,
  profiles = [],
  agents,
  trigger = 'trap',
  capabilities = {},
  authorization = {},
  validation = {},
  confirmedActions,
  saveState = 'idle',
  revision,
  error,
  onReloadConfirmed,
  onReapplyDraft,
  onCreateProfile,
  onOpenSettings,
  previewEngine,
  previewContext,
  previewTemplate,
  confirmTestAction,
  onTestAction,
  createActionId = actionId,
}: AutomationActionEditorProps) {
  const tr = useTranslate();
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [previewActionId, setPreviewActionId] = useState<string | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testError, setTestError] = useState<string | null>(null);
  const duplicateActionIds = useMemo(() => duplicateIds(actions), [actions]);
  const localGlobalErrors = useMemo(() => {
    try {
      validateActionIds(actions);
      return [];
    } catch (cause) {
      return [cause instanceof Error ? cause.message : String(cause)];
    }
  }, [actions]);
  const previewAction = actions.find((action) => action.id === previewActionId) ?? null;
  const draftDirty = confirmedActions
    ? JSON.stringify(confirmedActions) !== JSON.stringify(actions)
    : false;

  const add = (kind: AutomationAction['kind']) => {
    let index = actions.length;
    let id = createActionId(kind, index);
    while (actions.some((action) => action.id === id)) {
      index += 1;
      id = createActionId(kind, index);
    }
    onChange([...actions, actionDefaults(kind, id, trigger)]);
  };

  const handleTest = async (action: AutomationAction) => {
    setTestError(null);
    setTestingId(action.id);
    try {
      if (!onTestAction) throw new Error(tr('automationUi.testNotConfigured'));
      if (RISKY_TEST_KINDS.has(action.kind)) {
        if (!confirmTestAction) throw new Error(tr('automationUi.confirmBeforeTest'));
        if (!(await confirmTestAction(action))) return;
      }
      await onTestAction(action);
    } catch (cause) {
      setTestError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setTestingId(null);
    }
  };

  return (
    <View style={styles.root}>
      <View style={styles.heading}>
        <View style={styles.headingText}>
          <SectionTitle>{tr('automationUi.actionsTitle')}</SectionTitle>
          <Label tone="dim" size={11}>
            {tr('automationUi.orderedActions', {
              count: actions.length,
              value: actions.length === 1 ? '' : 's',
            })}
          </Label>
        </View>
        {revision !== undefined ? (
          <Label tone="dim" size={11}>
            {tr('automationUi.serverRevision', { revision })}
          </Label>
        ) : null}
      </View>
      {saveState !== 'idle' || draftDirty ? (
        <View accessibilityLiveRegion="polite" style={styles.status}>
          <Label
            tone={
              saveState === 'error' || saveState === 'conflict'
                ? 'error'
                : saveState === 'uncertain'
                  ? 'warn'
                  : saveState === 'success'
                    ? 'ok'
                    : 'dim'
            }
          >
            {draftDirty
              ? tr('automationUi.unsavedDraft', { saveState: saveStateLabel(saveState) })
              : saveStateLabel(saveState)}
          </Label>
          {error ? <Label tone="error">{error}</Label> : null}
          {saveState === 'conflict' ? (
            <Row style={styles.wrap}>
              {onReloadConfirmed ? (
                <Button
                  title={tr('automationUi.reloadServer')}
                  small
                  variant="ghost"
                  onPress={onReloadConfirmed}
                />
              ) : null}
              {onReapplyDraft ? (
                <Button
                  title={tr('automationUi.reapplyDraft')}
                  small
                  variant="ghost"
                  onPress={onReapplyDraft}
                />
              ) : null}
            </Row>
          ) : null}
        </View>
      ) : null}
      {localGlobalErrors.length || validation._global?.length ? (
        <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.errors}>
          {[...localGlobalErrors, ...(validation._global ?? [])].map((message) => (
            <Label key={message} tone="error">
              {message}
            </Label>
          ))}
        </View>
      ) : null}
      <ScrollView
        nativeID="automation-action-editor-scroll"
        accessibilityLabel={tr('automationUi.actionEditor')}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
      >
        <View style={styles.addSection}>
          <Label tone="dim" size={11}>
            {tr('automationUi.addAction')}
          </Label>
          <Row style={styles.wrap}>
            {ACTION_KINDS.filter((kind) => trigger === 'trap' || kind !== 'forward-trap').map(
              (kind) => (
                <Button
                  key={kind}
                  icon="add"
                  title={tr('automationUi.addKind', { value: actionKindLabel(kind) })}
                  small
                  variant="quiet"
                  disabled={
                    disabled || capabilities[actionCapability(kind)!]?.state === 'unavailable'
                  }
                  onPress={() => add(kind)}
                />
              ),
            )}
          </Row>
        </View>
        {actions.map((action, index) => {
          const errors = [
            ...validateAutomationAction(action),
            ...(validation[action.id] ?? []),
            ...(duplicateActionIds.has(action.id)
              ? [tr('automationUi.duplicateId', { id: action.id })]
              : []),
          ];
          const capabilityKey = actionCapability(action.kind);
          return (
            <AutomationActionCard
              key={action.id}
              action={action}
              index={index}
              total={actions.length}
              collapsed={collapsed.has(action.id)}
              disabled={disabled}
              validationErrors={[...new Set(errors)]}
              capability={capabilityKey ? capabilities[capabilityKey] : undefined}
              authorization={authorization[action.kind]}
              profiles={profiles}
              agents={agents}
              onChange={(next) =>
                onChange(actions.map((item) => (item.id === action.id ? next : item)))
              }
              onToggleCollapsed={() =>
                setCollapsed((current) => {
                  const next = new Set(current);
                  if (next.has(action.id)) next.delete(action.id);
                  else next.add(action.id);
                  return next;
                })
              }
              onRemove={() => {
                onChange(actions.filter((item) => item.id !== action.id));
                setPreviewActionId((current) => (current === action.id ? null : current));
              }}
              onMove={(toIndex) => onChange(move(actions, action.id, toIndex))}
              onPreview={() => setPreviewActionId(action.id)}
              onTest={onTestAction ? () => void handleTest(action) : undefined}
              onCreateProfile={onCreateProfile}
              onOpenSettings={onOpenSettings}
            />
          );
        })}
        {!actions.length ? <Label tone="dim">{tr('automationUi.noActions')}</Label> : null}
        {previewAction ? (
          <AutomationTemplatePreview
            action={previewAction}
            engine={previewEngine}
            trigger={trigger}
            context={previewContext}
            previewTemplate={previewTemplate}
          />
        ) : null}
        {testError ? (
          <View accessibilityRole="alert">
            <Label tone="error">{testError}</Label>
          </View>
        ) : null}
        {testingId ? (
          <View accessibilityLiveRegion="polite">
            <Label tone="dim">{tr('automationUi.testQueued')}</Label>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 8, minWidth: 0, flexShrink: 1 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headingText: { flex: 1, gap: 2 },
  status: { gap: 4 },
  errors: { gap: 3 },
  scroll: { flexShrink: 1 },
  scrollContent: { gap: 8, paddingBottom: 12 },
  addSection: { gap: 4 },
  wrap: { flexWrap: 'wrap' },
});
