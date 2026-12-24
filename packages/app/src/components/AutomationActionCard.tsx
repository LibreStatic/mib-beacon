import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { AutomationAction, CapabilityAvailability } from '@mibbeacon/core/client';
import {
  Button,
  Card,
  Chip,
  Field,
  Label,
  Row,
  SectionTitle,
  Text,
  ThemedSwitch,
  useTheme,
} from '@mibbeacon/ui';
import {
  actionCapability,
  actionCapabilityMessage,
  validateAutomationAction,
} from '../automation/action-draft';
import { useTranslate } from '../i18n/context';
import { translateNow } from '../i18n/runtime';

export type AutomationProfileKind = 'smtp' | 'command-template' | 'shell-script' | 'sound';

/** Profile metadata is deliberately smaller than the engine record: secrets/config are not UI data. */
export interface AutomationProfileOption {
  id: string;
  name: string;
  kind: AutomationProfileKind;
  enabled?: boolean;
  credentialRequired?: boolean;
}

export interface AutomationAgentOption {
  id: string;
  name: string;
}

export interface AutomationActionAuthorization {
  allowed: boolean;
  reason: string;
  alternative?: string;
}

export const ACTION_KIND_LABELS: Record<AutomationAction['kind'], string> = {
  notify: 'Notification',
  sound: 'Sound',
  email: 'Email',
  'forward-trap': 'Forward trap',
  command: 'Command',
  shell: 'Shell script',
};

export function actionKindLabel(kind: AutomationAction['kind']): string {
  return translateNow(`automationUi.kind_${kind}`);
}

/** SNMP notification types, written the way the protocol names them in every language. */
function forwardModeLabel(mode: 'trap' | 'inform'): string {
  return mode === 'inform' ? 'Inform' : 'Trap';
}

const SECRET_KEY = /(secret|password|token|community|authkey|privkey|credential)/i;

export interface AutomationActionCardProps {
  action: AutomationAction;
  index: number;
  total: number;
  collapsed?: boolean;
  disabled?: boolean;
  validationErrors?: readonly string[];
  capability?: CapabilityAvailability;
  authorization?: AutomationActionAuthorization;
  profiles?: readonly AutomationProfileOption[];
  /** Saved agents to forward to; without them the ID is typed. */
  agents?: readonly AutomationAgentOption[];
  onChange: (action: AutomationAction) => void;
  onToggleCollapsed?: () => void;
  onRemove: () => void;
  onMove: (toIndex: number) => void;
  onPreview?: () => void;
  /** The parent should create an audited, explicitly manual test run. */
  onTest?: () => void | Promise<void>;
  onCreateProfile?: (
    kind: AutomationProfileKind,
  ) => AutomationProfileOption | null | Promise<AutomationProfileOption | null>;
  onOpenSettings?: (settingsTarget: string) => void;
}

/** Names what an action points at; internal identifiers are never shown. */
function summarize(
  action: AutomationAction,
  profiles: readonly AutomationProfileOption[],
  agents: readonly AutomationAgentOption[],
): string {
  const profile = (id: string, missing: string) =>
    id
      ? (profiles.find((item) => item.id === id)?.name ?? translateNow('toolsUi.unknownProfile'))
      : translateNow(missing as 'automationUi.noTemplate');
  const agent = (id: string) =>
    id
      ? (agents.find((item) => item.id === id)?.name ?? translateNow('toolsUi.unknownAgent'))
      : translateNow('automationUi.noAgent');
  switch (action.kind) {
    case 'notify':
      return action.titleTemplate || translateNow('automationUi.untitledNotification');
    case 'sound':
      return `${action.soundId || translateNow('automationUi.noSound')} · ${translateNow('automationUi.repeats', { count: action.repeat })}`;
    case 'email':
      return `${profile(action.profileId, 'automationUi.noSmtpShort')} · ${translateNow('automationUi.recipientCount', { count: action.to.length })}`;
    case 'forward-trap':
      return `${agent(action.agentId)} · ${forwardModeLabel(action.mode)}`;
    case 'command':
      return profile(action.templateId, 'automationUi.noTemplate');
    case 'shell':
      return profile(action.scriptId, 'automationUi.noScript');
  }
}

function formatArguments(argumentsMap: Record<string, string>): string {
  return Object.entries(argumentsMap)
    .map(([key, value]) => `${key}=${SECRET_KEY.test(key) ? '' : value}`)
    .join('\n');
}

function parseArguments(value: string): Record<string, string> {
  return Object.fromEntries(
    value
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const separator = line.indexOf('=');
        return separator < 0
          ? [line, '']
          : [line.slice(0, separator).trim(), line.slice(separator + 1)];
      })
      .filter(([key]) => Boolean(key)),
  );
}

/**
 * A field whose value is parsed from text. The typed text is kept while it still
 * means the same value, so separators and new lines can be entered.
 */
function ParsedField<T>({
  value,
  format,
  parse,
  onChange,
  ...field
}: {
  label: string;
  multiline?: boolean;
  value: T;
  format: (value: T) => string;
  parse: (text: string) => T;
  onChange: (value: T) => void;
}) {
  const [text, setText] = useState(() => format(value));
  const current = JSON.stringify(parse(text)) === JSON.stringify(value) ? text : format(value);
  return (
    <Field
      {...field}
      value={current}
      onChangeText={(next) => {
        setText(next);
        onChange(parse(next));
      }}
    />
  );
}

const formatRecipients = (to: string[]) => to.join(', ');
const parseRecipients = (value: string) =>
  value
    .split(/[,;\n]/)
    .map((item) => item.trim())
    .filter(Boolean);

function GateMessage({
  capability,
  authorization,
  action,
  onOpenSettings,
}: {
  capability?: CapabilityAvailability;
  authorization?: AutomationActionAuthorization;
  action: AutomationAction;
  onOpenSettings?: (settingsTarget: string) => void;
}) {
  const tr = useTranslate();
  const capabilityKey = actionCapability(action.kind);
  const capabilityMessage = capabilityKey
    ? actionCapabilityMessage(action.kind, capability)
    : undefined;
  if (!capabilityMessage && authorization?.allowed !== false) return null;
  const settingsTarget =
    capability?.state === 'requires-configuration' ? capability.settingsTarget : undefined;
  return (
    <View
      style={styles.gate}
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
      accessibilityLabel={tr('automationUi.availability', {
        value: actionKindLabel(action.kind),
      })}
    >
      <SectionTitle>{tr('automationUi.actionGate')}</SectionTitle>
      {capabilityMessage ? <Label tone="warn">{capabilityMessage}</Label> : null}
      {authorization?.allowed === false ? <Label tone="warn">{authorization.reason}</Label> : null}
      {authorization?.alternative ? (
        <Label tone="dim">
          {tr('automationUi.alternative', { alternative: authorization.alternative })}
        </Label>
      ) : null}
      {settingsTarget && onOpenSettings ? (
        <Button
          title={tr('automationUi.openSettings')}
          small
          variant="text"
          onPress={() => onOpenSettings(settingsTarget)}
        />
      ) : null}
    </View>
  );
}

export function AutomationActionCard({
  action,
  index,
  total,
  collapsed = false,
  disabled = false,
  validationErrors = [],
  capability,
  authorization,
  profiles = [],
  agents,
  onChange,
  onToggleCollapsed,
  onRemove,
  onMove,
  onPreview,
  onTest,
  onCreateProfile,
  onOpenSettings,
}: AutomationActionCardProps) {
  const tr = useTranslate();
  const t = useTheme();
  const translate = useTranslate();
  const [creatingProfile, setCreatingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const capabilityBlocked = capability?.state !== undefined && capability.state !== 'available';
  const authorizationBlocked = authorization?.allowed === false;
  const operationBlocked = disabled || capabilityBlocked || authorizationBlocked;
  const localErrors = validateAutomationAction(action);
  const errors = [...new Set([...localErrors, ...validationErrors])];
  const update = (next: AutomationAction) => onChange({ ...next, id: action.id });

  const createSmtpProfile = async () => {
    if (!onCreateProfile || creatingProfile) return;
    setCreatingProfile(true);
    setProfileError(null);
    try {
      const created = await onCreateProfile('smtp');
      if (created) update({ ...action, kind: 'email', profileId: created.id } as AutomationAction);
    } catch (cause) {
      setProfileError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setCreatingProfile(false);
    }
  };

  const profileChips = (
    kind: AutomationProfileKind,
    selected: string,
    select: (id: string) => void,
  ) => (
    <>
      <Label tone="dim" size={11}>
        {translate('trapsUi.chooseProfile')}
      </Label>
      <Row style={styles.wrap}>
        {profiles
          .filter((profile) => profile.kind === kind && profile.enabled !== false)
          .map((profile) => (
            <Chip
              key={profile.id}
              label={profile.name}
              active={selected === profile.id}
              disabled={disabled}
              onPress={() => select(profile.id)}
            />
          ))}
      </Row>
    </>
  );

  const renderFields = () => {
    switch (action.kind) {
      case 'notify':
        return (
          <>
            <Field
              label={tr('automationUi.titleTemplate')}
              value={action.titleTemplate}
              onChangeText={(value) => update({ ...action, titleTemplate: value })}
            />
            <Field
              label={tr('automationUi.bodyTemplate')}
              multiline
              value={action.bodyTemplate}
              onChangeText={(value) => update({ ...action, bodyTemplate: value })}
            />
          </>
        );
      case 'sound':
        return (
          <>
            <Field
              label={tr('automationUi.configuredSound')}
              value={action.soundId}
              onChangeText={(value) => update({ ...action, soundId: value })}
            />
            <Label tone="dim" size={11}>
              {tr('automationUi.repeatCount')}
            </Label>
            <Row style={styles.wrap}>
              {([1, 2, 3] as const).map((repeat) => (
                <Chip
                  key={repeat}
                  label={String(repeat)}
                  active={action.repeat === repeat}
                  disabled={disabled}
                  onPress={() => update({ ...action, repeat })}
                />
              ))}
            </Row>
          </>
        );
      case 'email': {
        const smtpProfiles = profiles.filter(
          (profile) => profile.kind === 'smtp' && profile.enabled !== false,
        );
        return (
          <>
            <Label tone="dim" size={11}>
              {tr('automationUi.smtpProfile')}
            </Label>
            <View
              accessibilityRole="radiogroup"
              accessibilityLabel={tr('automationUi.smtpProfiles')}
            >
              <Row style={styles.wrap}>
                {smtpProfiles.map((profile) => (
                  <Chip
                    key={profile.id}
                    label={profile.name}
                    active={action.profileId === profile.id}
                    disabled={disabled}
                    onPress={() => update({ ...action, profileId: profile.id })}
                  />
                ))}
                {onCreateProfile ? (
                  <Button
                    title={tr('automationUi.createSmtp')}
                    small
                    variant="text"
                    loading={creatingProfile}
                    loadingTitle={tr('automationUi.creating')}
                    onPress={() => void createSmtpProfile()}
                  />
                ) : null}
              </Row>
            </View>
            {profileError ? <Label tone="error">{profileError}</Label> : null}
            {!smtpProfiles.length && !onCreateProfile ? (
              <Label tone="warn">{tr('automationUi.noSmtp')}</Label>
            ) : null}
            <ParsedField
              label={tr('automationUi.recipients')}
              value={action.to}
              format={formatRecipients}
              parse={parseRecipients}
              onChange={(to) => update({ ...action, to })}
            />
            <Field
              label={tr('automationUi.subjectTemplate')}
              value={action.subjectTemplate}
              onChangeText={(value) => update({ ...action, subjectTemplate: value })}
            />
            <Field
              label={tr('automationUi.bodyTemplate')}
              multiline
              value={action.bodyTemplate}
              onChangeText={(value) => update({ ...action, bodyTemplate: value })}
            />
          </>
        );
      }
      case 'forward-trap':
        return (
          <>
            {agents ? (
              <>
                <Label tone="dim" size={11}>
                  {translate('trapsUi.chooseAgent')}
                </Label>
                <Row style={styles.wrap}>
                  {agents.map((agent) => (
                    <Chip
                      key={agent.id}
                      label={agent.name}
                      active={action.agentId === agent.id}
                      disabled={disabled}
                      onPress={() => update({ ...action, agentId: agent.id })}
                    />
                  ))}
                </Row>
                {!agents.length ? <Label tone="warn">{translate('trapsUi.noAgents')}</Label> : null}
              </>
            ) : (
              <Field
                label={tr('automationUi.savedAgentId')}
                value={action.agentId}
                onChangeText={(value) => update({ ...action, agentId: value })}
              />
            )}
            <Label tone="dim" size={11}>
              {tr('automationUi.forwardMode')}
            </Label>
            <Row style={styles.wrap}>
              {(['trap', 'inform'] as const).map((mode) => (
                <Chip
                  key={mode}
                  label={forwardModeLabel(mode)}
                  active={action.mode === mode}
                  disabled={disabled}
                  onPress={() => update({ ...action, mode })}
                />
              ))}
            </Row>
          </>
        );
      case 'command':
        return (
          <>
            {profileChips('command-template', action.templateId, (templateId) =>
              update({ ...action, templateId }),
            )}
            <ParsedField
              label={tr('automationUi.argumentValues')}
              multiline
              value={action.arguments}
              format={formatArguments}
              parse={parseArguments}
              onChange={(args) => update({ ...action, arguments: args })}
            />
          </>
        );
      case 'shell':
        return (
          <>
            {profileChips('shell-script', action.scriptId, (scriptId) =>
              update({ ...action, scriptId }),
            )}
            <ParsedField
              label={tr('automationUi.envInputs')}
              multiline
              value={action.arguments}
              format={formatArguments}
              parse={parseArguments}
              onChange={(args) => update({ ...action, arguments: args })}
            />
          </>
        );
    }
  };

  return (
    <Card style={[styles.card, { borderColor: errors.length ? t.error : t.components.divider }]}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <SectionTitle>{`${index + 1}. ${actionKindLabel(action.kind)}`}</SectionTitle>
          <Text numberOfLines={collapsed ? 1 : undefined} style={{ color: t.text }}>
            {summarize(action, profiles, agents ?? [])}
          </Text>
        </View>
        <ThemedSwitch
          value={action.enabled !== false}
          disabled={operationBlocked}
          accessibilityLabel={tr('automationUi.enableAction', {
            value: actionKindLabel(action.kind),
          })}
          onValueChange={(enabled) => update({ ...action, enabled })}
        />
      </View>
      <Row style={styles.wrap}>
        <Button
          title={collapsed ? tr('automationUi.expand') : tr('automationUi.collapse')}
          small
          variant="text"
          onPress={onToggleCollapsed ?? (() => undefined)}
        />
        <Button
          icon="sort-up"
          title={tr('automationUi.moveUp')}
          small
          variant="text"
          disabled={index === 0 || disabled}
          onPress={() => onMove(index - 1)}
        />
        <Button
          icon="sort-down"
          title={tr('automationUi.moveDown')}
          small
          variant="text"
          disabled={index === total - 1 || disabled}
          onPress={() => onMove(index + 1)}
        />
        {onPreview ? (
          <Button
            icon="eye"
            title={tr('automationUi.preview')}
            small
            variant="text"
            disabled={disabled}
            onPress={onPreview}
          />
        ) : null}
        {onTest ? (
          <Button
            icon="play"
            title={tr('automationUi.manualTest')}
            small
            variant="text"
            disabled={operationBlocked || action.enabled === false}
            onPress={() => void onTest()}
          />
        ) : null}
        <Button
          icon="delete"
          title={tr('automationUi.remove')}
          small
          variant="danger"
          disabled={disabled}
          onPress={onRemove}
        />
      </Row>
      <GateMessage
        capability={capability}
        authorization={authorization}
        action={action}
        onOpenSettings={onOpenSettings}
      />
      {action.importRequired ? <Label tone="warn">{tr('automationUi.needsRepair')}</Label> : null}
      {!collapsed ? <View style={styles.fields}>{renderFields()}</View> : null}
      {errors.length ? (
        <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.errors}>
          {errors.map((error) => (
            <Label key={error} tone="error">
              {error}
            </Label>
          ))}
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 8 },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  headerText: { flex: 1, minWidth: 0, gap: 3 },
  fields: { gap: 8 },
  errors: { gap: 3 },
  gate: { gap: 4, padding: 8, borderWidth: 1, borderRadius: 8 },
  wrap: { flexWrap: 'wrap' },
});
