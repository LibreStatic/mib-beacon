import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import type {
  AutomationProfile,
  AutomationSettings,
  EngineCapabilities,
} from '@mibbeacon/core/client';
import { Button, Field, Label, Row, ThemedSwitch } from '@mibbeacon/ui';
import { useAutomationUiCommands } from '../automation-ui-commands';
import { useEngine } from '../engine-context';
import { useTranslate } from '../i18n/context';
import { shareText } from '../share-text';
import { SettingActions, SettingRow, SettingsBlock } from '../screens/settings/setting-row';
import { AutomationRunHistory } from './AutomationRunHistory';
import { AutomationSmtpProfileForm } from './AutomationSmtpProfileForm';

type Limit = 'rateLimitPerMinute' | 'retentionDays';
type ScriptKind = 'command-template' | 'shell-script';

const message = (cause: unknown) => (cause instanceof Error ? cause.message : String(cause));
const wrap = { flexWrap: 'wrap' as const };
const rowActions = { flexWrap: 'wrap' as const, justifyContent: 'flex-end' as const };

/** SMTP and command profiles, execution switches, limits and run history. */
export function AutomationSettingsCards() {
  const engine = useEngine();
  const translate = useTranslate();
  const [profiles, setProfiles] = useState<AutomationProfile[]>([]);
  const [capabilities, setCapabilities] = useState<EngineCapabilities | null>(null);
  // Confirmed values come from the engine; drafts keep what is being typed.
  const [confirmed, setConfirmed] = useState<AutomationSettings | null>(null);
  const [drafts, setDrafts] = useState<Partial<Record<Limit, string>>>({});
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; text: string } | null>(null);
  const [smtpEditor, setSmtpEditor] = useState<AutomationProfile | 'new' | null>(null);
  const [scriptEditor, setScriptEditor] = useState<{
    kind: ScriptKind;
    existing: AutomationProfile | null;
    name: string;
    executable: string;
    fixedArgs: string;
    script: string;
  } | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const sequence = useRef(0);
  const pending = useAutomationUiCommands((state) => state.pending);
  const [runRequest, setRunRequest] = useState<{
    action: 'retry-run' | 'cancel-run';
    sequence: number;
  } | null>(null);

  const fail = useCallback(
    (cause: unknown) => setNotice({ error: true, text: message(cause) }),
    [],
  );
  const reload = useCallback(async () => {
    const request = ++sequence.current;
    const [list, settings, info] = await Promise.all([
      engine.automation.profiles.list(),
      engine.automation.settings.get(),
      engine.system.info(),
    ]);
    if (request !== sequence.current) return;
    setProfiles(list);
    setConfirmed(settings);
    setCapabilities(info.capabilities);
  }, [engine]);
  useEffect(() => {
    void reload().catch(fail);
    return () => {
      sequence.current += 1;
    };
  }, [reload, fail]);

  const update = async (patch: Partial<AutomationSettings>) => {
    setSaving(true);
    setNotice({ error: false, text: translate('trapsUi.saving') });
    try {
      await engine.automation.settings.update(patch);
      setDrafts({});
      setNotice(null);
    } catch (cause) {
      fail(cause);
    } finally {
      // Reconcile with the engine whether the change was accepted or not.
      await reload().catch(fail);
      setSaving(false);
    }
  };

  const test = useCallback(
    async (id: string) => {
      setNotice({ error: false, text: translate('trapsUi.testQueued') });
      try {
        const result = await engine.automation.profiles.test(id);
        setNotice({ error: !result.ok, text: result.message });
      } catch (cause) {
        fail(cause);
      }
    },
    [engine, fail, translate],
  );

  const remove = async (id: string) => {
    setRemovingId(null);
    try {
      await engine.automation.profiles.remove(id);
      await reload();
    } catch (cause) {
      fail(cause);
    }
  };

  const smtp = profiles.filter((profile) => profile.kind === 'smtp');
  const scripts = profiles.filter((profile) => profile.kind !== 'smtp');

  useEffect(() => {
    if (!pending) return;
    if (pending.action === 'pause-queue' || pending.action === 'resume-queue') {
      // The stored settings must be known before they are patched.
      if (!confirmed) return;
      void update({ queuePaused: pending.action === 'pause-queue' });
    } else if (pending.action === 'retry-run' || pending.action === 'cancel-run') {
      setRunRequest({ action: pending.action, sequence: pending.sequence });
    } else if (pending.action === 'test-profile') {
      // Wait for the profile list before choosing.
      if (!confirmed) return;
      if (smtp.length === 1) void test(smtp[0]!.id);
      else if (smtp.length === 0) setSmtpEditor('new');
      else setNotice({ error: false, text: translate('trapsUi.chooseProfile') });
    }
    useAutomationUiCommands.getState().done();
    // `update` is recreated every render and reads the same state listed here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending, confirmed, smtp, test, translate]);

  const saveScript = async () => {
    if (!scriptEditor) return;
    const { kind, existing, name, executable, fixedArgs, script } = scriptEditor;
    try {
      await engine.automation.profiles.save({
        ...(existing ? { id: existing.id, expectedUpdatedAt: existing.updatedAt } : {}),
        kind,
        name: name.trim(),
        enabled: true,
        config:
          kind === 'command-template'
            ? {
                executable: executable.trim(),
                fixedArgs: fixedArgs.split('\n').filter((line) => line !== ''),
              }
            : { script },
      });
      setScriptEditor(null);
      setNotice({ error: false, text: translate('trapsUi.profileSaved') });
      await reload();
    } catch (cause) {
      fail(cause);
    }
  };

  const openScript = (kind: ScriptKind, existing: AutomationProfile | null) =>
    setScriptEditor({
      kind,
      existing,
      name: existing?.name ?? '',
      executable: String(existing?.config.executable ?? ''),
      fixedArgs: Array.isArray(existing?.config.fixedArgs)
        ? (existing.config.fixedArgs as string[]).join('\n')
        : '',
      script: String(existing?.config.script ?? ''),
    });

  const profileRow = (profile: AutomationProfile) => (
    <View key={profile.id}>
      <SettingRow
        label={profile.name}
        hint={
          profile.kind === 'smtp'
            ? String(profile.config.host ?? '')
            : String(profile.config.executable ?? translate('trapsUi.kind_shell'))
        }
      >
        <Row style={rowActions}>
          {profile.kind === 'smtp' ? (
            <Button
              title={translate('trapsUi.test')}
              small
              variant="ghost"
              onPress={() => void test(profile.id)}
            />
          ) : null}
          <Button
            title={translate('trapsUi.edit')}
            small
            variant="ghost"
            onPress={() =>
              profile.kind === 'smtp'
                ? setSmtpEditor(profile)
                : openScript(profile.kind as ScriptKind, profile)
            }
          />
          <Button
            title={translate('trapsUi.remove')}
            small
            variant="danger"
            onPress={() => setRemovingId(profile.id)}
          />
        </Row>
      </SettingRow>
      {removingId === profile.id ? (
        <Row style={wrap}>
          <Label size={11}>{translate('trapsUi.confirmRemove', { name: profile.name })}</Label>
          <Button
            title={translate('trapsUi.confirm')}
            small
            variant="danger"
            onPress={() => void remove(profile.id)}
          />
          <Button
            title={translate('trapsUi.cancelRun')}
            small
            variant="ghost"
            onPress={() => setRemovingId(null)}
          />
        </Row>
      ) : null}
    </View>
  );

  const switchRow = (
    key: 'commandActionsEnabled' | 'shellActionsEnabled',
    label: 'trapsUi.commandSwitch' | 'trapsUi.shellSwitch',
  ) => (
    <SettingRow label={translate(label)} inline>
      <ThemedSwitch
        accessibilityLabel={translate(label)}
        value={confirmed?.[key] ?? false}
        disabled={!confirmed || saving}
        onValueChange={(value) => {
          if (confirmed && !saving) void update({ [key]: value });
        }}
      />
    </SettingRow>
  );

  const limitField = (key: Limit, label: 'trapsUi.rateLimit' | 'trapsUi.retention') => (
    <SettingRow label={translate(label)}>
      <View style={{ flexDirection: 'row' }}>
        <Field
          accessibilityLabel={translate(label)}
          value={drafts[key] ?? String(confirmed?.[key] ?? '')}
          keyboardType="numeric"
          onChangeText={(value) => setDrafts((current) => ({ ...current, [key]: value }))}
        />
      </View>
    </SettingRow>
  );

  const commandsSupported = capabilities && capabilities.commandDirect.state !== 'unavailable';
  const shellSupported = capabilities && capabilities.commandShell.state !== 'unavailable';

  return (
    <>
      <SettingsBlock title={translate('trapsUi.smtpProfiles')}>
        {smtp.map(profileRow)}
        {smtpEditor ? (
          <AutomationSmtpProfileForm
            key={smtpEditor === 'new' ? 'new' : smtpEditor.id}
            engine={engine}
            existing={smtpEditor === 'new' ? null : smtpEditor}
            onCancel={() => setSmtpEditor(null)}
            onSaved={() => {
              setSmtpEditor(null);
              setNotice({ error: false, text: translate('trapsUi.profileSaved') });
              void reload().catch(fail);
            }}
          />
        ) : (
          <SettingActions>
            <Button
              icon="add"
              title={translate('trapsUi.createSmtp')}
              small
              variant="ghost"
              onPress={() => setSmtpEditor('new')}
            />
          </SettingActions>
        )}
        {notice ? (
          <Label tone={notice.error ? 'error' : 'dim'} size={11}>
            {notice.text}
          </Label>
        ) : null}
      </SettingsBlock>
      <SettingsBlock
        title={translate('trapsUi.limitsTitle')}
        description={translate('trapsUi.limitsHelp')}
      >
        {limitField('rateLimitPerMinute', 'trapsUi.rateLimit')}
        {limitField('retentionDays', 'trapsUi.retention')}
        <SettingActions>
          <Button
            title={translate('trapsUi.apply')}
            small
            disabled={saving || Object.keys(drafts).length === 0}
            onPress={() =>
              void update(
                Object.fromEntries(
                  Object.entries(drafts).map(([key, value]) => [key, Number(value)]),
                ),
              )
            }
          />
        </SettingActions>
      </SettingsBlock>
      {commandsSupported || shellSupported ? (
        <SettingsBlock
          title={translate('trapsUi.commandProfiles')}
          description={translate('trapsUi.commandHelp')}
        >
          {commandsSupported ? switchRow('commandActionsEnabled', 'trapsUi.commandSwitch') : null}
          {shellSupported ? switchRow('shellActionsEnabled', 'trapsUi.shellSwitch') : null}
          {scripts.map(profileRow)}
          {scriptEditor ? (
            <View style={{ gap: 8 }}>
              <Field
                label={translate('trapsUi.profileName')}
                value={scriptEditor.name}
                onChangeText={(name) => setScriptEditor({ ...scriptEditor, name })}
              />
              {scriptEditor.kind === 'command-template' ? (
                <>
                  <Field
                    label={translate('trapsUi.executable')}
                    value={scriptEditor.executable}
                    autoCapitalize="none"
                    onChangeText={(executable) => setScriptEditor({ ...scriptEditor, executable })}
                  />
                  <Field
                    label={translate('trapsUi.fixedArgs')}
                    value={scriptEditor.fixedArgs}
                    autoCapitalize="none"
                    multiline
                    onChangeText={(fixedArgs) => setScriptEditor({ ...scriptEditor, fixedArgs })}
                  />
                </>
              ) : (
                <Field
                  label={translate('trapsUi.script')}
                  value={scriptEditor.script}
                  autoCapitalize="none"
                  multiline
                  onChangeText={(script) => setScriptEditor({ ...scriptEditor, script })}
                />
              )}
              <Row style={wrap}>
                <Button title={translate('trapsUi.save')} small onPress={() => void saveScript()} />
                <Button
                  title={translate('trapsUi.cancelEdit')}
                  small
                  variant="ghost"
                  onPress={() => setScriptEditor(null)}
                />
              </Row>
            </View>
          ) : (
            <Row style={wrap}>
              {capabilities?.commandDirect.state === 'available' ? (
                <Button
                  title={translate('trapsUi.addCommand')}
                  small
                  onPress={() => openScript('command-template', null)}
                />
              ) : null}
              {capabilities?.commandShell.state === 'available' ? (
                <Button
                  title={translate('trapsUi.addScript')}
                  small
                  onPress={() => openScript('shell-script', null)}
                />
              ) : null}
            </Row>
          )}
        </SettingsBlock>
      ) : null}
      <SettingsBlock>
        {confirmed ? (
          <SettingRow
            label={translate('trapsUi.queuePause')}
            hint={confirmed.queuePaused ? translate('trapsUi.queuePausedNote') : undefined}
            inline
          >
            <ThemedSwitch
              accessibilityLabel={translate('trapsUi.queuePause')}
              value={confirmed.queuePaused}
              disabled={saving}
              onValueChange={(queuePaused) => {
                if (!saving) void update({ queuePaused });
              }}
            />
          </SettingRow>
        ) : null}
        <AutomationRunHistory
          request={runRequest}
          onExport={(content) => shareText(content, 'mibbeacon-automation-runs.json')}
        />
      </SettingsBlock>
    </>
  );
}
