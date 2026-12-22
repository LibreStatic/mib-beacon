import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { AutomationAction, CapabilityAvailability } from '@mibbeacon/core/client';
import {
  Button,
  Card,
  Chip,
  Field,
  Label,
  Mono,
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

function summarize(action: AutomationAction): string {
  switch (action.kind) {
    case 'notify':
      return action.titleTemplate || 'Untitled notification';
    case 'sound':
      return `${action.soundId || 'No sound'} · ${action.repeat} repeat${action.repeat === 1 ? '' : 's'}`;
    case 'email':
      return `${action.profileId || 'No SMTP profile'} · ${action.to.length} recipient${action.to.length === 1 ? '' : 's'}`;
    case 'forward-trap':
      return `${action.agentId || 'No agent'} · ${action.mode}`;
    case 'command':
      return action.templateId || 'No allowlisted template';
    case 'shell':
      return action.scriptId || 'No saved script';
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
      accessibilityLabel={`${ACTION_KIND_LABELS[action.kind]} availability`}
    >
      <SectionTitle>Action gate</SectionTitle>
      {capabilityMessage ? <Label tone="warn">{capabilityMessage}</Label> : null}
      {authorization?.allowed === false ? <Label tone="warn">{authorization.reason}</Label> : null}
      {authorization?.alternative ? (
        <Label tone="dim">Alternative: {authorization.alternative}</Label>
      ) : null}
      {settingsTarget && onOpenSettings ? (
        <Button
          title="Open Settings"
          small
          variant="ghost"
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
              label="Title template"
              value={action.titleTemplate}
              onChangeText={(value) => update({ ...action, titleTemplate: value })}
            />
            <Field
              label="Body template"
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
              label="Configured sound"
              value={action.soundId}
              onChangeText={(value) => update({ ...action, soundId: value })}
            />
            <Label tone="dim" size={11}>
              Repeat count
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
              SMTP profile
            </Label>
            <View accessibilityRole="radiogroup" accessibilityLabel="SMTP profiles">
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
                    title="Create SMTP profile"
                    small
                    variant="ghost"
                    loading={creatingProfile}
                    loadingTitle="Creating…"
                    onPress={() => void createSmtpProfile()}
                  />
                ) : null}
              </Row>
            </View>
            {profileError ? <Label tone="error">{profileError}</Label> : null}
            {!smtpProfiles.length && !onCreateProfile ? (
              <Label tone="warn">
                No SMTP profile is configured. Create one in context before enabling this action.
              </Label>
            ) : null}
            <ParsedField
              label="Recipients (comma separated)"
              value={action.to}
              format={formatRecipients}
              parse={parseRecipients}
              onChange={(to) => update({ ...action, to })}
            />
            <Field
              label="Subject template"
              value={action.subjectTemplate}
              onChangeText={(value) => update({ ...action, subjectTemplate: value })}
            />
            <Field
              label="Body template"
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
                label="Saved agent ID"
                value={action.agentId}
                onChangeText={(value) => update({ ...action, agentId: value })}
              />
            )}
            <Label tone="dim" size={11}>
              Forward mode
            </Label>
            <Row style={styles.wrap}>
              {(['trap', 'inform'] as const).map((mode) => (
                <Chip
                  key={mode}
                  label={mode}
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
              label="Argument values (key=value per line)"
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
              label="Environment inputs (key=value per line)"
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
    <Card style={[styles.card, { borderColor: errors.length ? t.error : t.border }]}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <SectionTitle>{`${index + 1}. ${ACTION_KIND_LABELS[action.kind]}`}</SectionTitle>
          <Text numberOfLines={collapsed ? 1 : undefined} style={{ color: t.text }}>
            {summarize(action)}
          </Text>
          <Mono dim size={10}>
            {action.id}
          </Mono>
        </View>
        <ThemedSwitch
          value={action.enabled !== false}
          disabled={operationBlocked}
          accessibilityLabel={`Enable ${ACTION_KIND_LABELS[action.kind]} action`}
          onValueChange={(enabled) => update({ ...action, enabled })}
        />
      </View>
      <Row style={styles.wrap}>
        <Button
          title={collapsed ? 'Expand' : 'Collapse'}
          small
          variant="ghost"
          onPress={onToggleCollapsed ?? (() => undefined)}
        />
        <Button
          title="Move up"
          small
          variant="ghost"
          disabled={index === 0 || disabled}
          onPress={() => onMove(index - 1)}
        />
        <Button
          title="Move down"
          small
          variant="ghost"
          disabled={index === total - 1 || disabled}
          onPress={() => onMove(index + 1)}
        />
        {onPreview ? (
          <Button title="Preview" small variant="ghost" disabled={disabled} onPress={onPreview} />
        ) : null}
        {onTest ? (
          <Button
            title="Manual test"
            small
            variant="ghost"
            disabled={operationBlocked || action.enabled === false}
            onPress={() => void onTest()}
          />
        ) : null}
        <Button title="Remove" small variant="danger" disabled={disabled} onPress={onRemove} />
      </Row>
      <GateMessage
        capability={capability}
        authorization={authorization}
        action={action}
        onOpenSettings={onOpenSettings}
      />
      {action.importRequired ? (
        <Label tone="warn">
          This imported action needs configuration and remains disabled until repaired.
        </Label>
      ) : null}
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
