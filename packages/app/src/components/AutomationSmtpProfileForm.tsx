import { useState } from 'react';
import { View } from 'react-native';
import type { AutomationProfile, EngineAPI } from '@mibbeacon/core/client';
import { Button, Field, Label, Row, SegmentedControl } from '@mibbeacon/ui';
import {
  buildSmtpProfileDraft,
  EMPTY_SMTP_FORM,
  smtpFormFrom,
  type SmtpForm,
} from '../automation/profile-drafts';
import { useTranslate } from '../i18n/context';

/** Creates or edits a complete SMTP profile; the password is write-only. */
export function AutomationSmtpProfileForm({
  engine,
  existing,
  onSaved,
  onCancel,
  onBusyChange,
}: {
  engine: EngineAPI;
  existing?: AutomationProfile | null;
  onSaved: (profile: AutomationProfile) => void;
  onCancel?: () => void;
  /** Lets a surrounding dialog refuse to close while the save is pending. */
  onBusyChange?: (busy: boolean) => void;
}) {
  const translate = useTranslate();
  const [form, setForm] = useState<SmtpForm>(() =>
    existing ? smtpFormFrom(existing) : EMPTY_SMTP_FORM,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const patch = (next: Partial<SmtpForm>) => setForm((current) => ({ ...current, ...next }));
  const save = async () => {
    setBusy(true);
    onBusyChange?.(true);
    setError(null);
    try {
      const saved = await engine.automation.profiles.save(buildSmtpProfileDraft(form, existing));
      patch({ password: '' });
      onSaved(saved);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
      onBusyChange?.(false);
    }
  };
  return (
    <View style={{ gap: 8 }}>
      <Field
        label={translate('trapsUi.profileName')}
        value={form.name}
        onChangeText={(name) => patch({ name })}
      />
      <Field
        label={translate('trapsUi.smtpHost')}
        value={form.host}
        autoCapitalize="none"
        onChangeText={(host) => patch({ host })}
      />
      <Field
        label={translate('trapsUi.smtpPort')}
        value={form.port}
        keyboardType="number-pad"
        onChangeText={(port) => patch({ port })}
      />
      <Label tone="dim" size={12}>
        {translate('trapsUi.smtpTls')}
      </Label>
      <SegmentedControl
        label={translate('trapsUi.smtpTls')}
        value={form.secure ? 'implicit' : 'starttls'}
        options={[
          { value: 'starttls', label: translate('trapsUi.smtpStartTls') },
          { value: 'implicit', label: translate('trapsUi.smtpImplicit') },
        ]}
        onChange={(mode) => {
          const secure = mode === 'implicit';
          const other = secure ? '587' : '465';
          patch({ secure, port: form.port === other ? (secure ? '465' : '587') : form.port });
        }}
      />
      <Field
        label={translate('trapsUi.smtpUser')}
        value={form.username}
        autoCapitalize="none"
        onChangeText={(username) => patch({ username })}
      />
      <Field
        label={translate(existing ? 'trapsUi.smtpKeepPassword' : 'trapsUi.smtpPassword')}
        value={form.password}
        secureTextEntry
        autoCapitalize="none"
        onChangeText={(password) => patch({ password })}
      />
      <Field
        label={translate('trapsUi.smtpCa')}
        value={form.ca}
        multiline
        autoCapitalize="none"
        onChangeText={(ca) => patch({ ca })}
      />
      {error ? <Label tone="error">{error}</Label> : null}
      <Row style={{ flexWrap: 'wrap' }}>
        <Button
          title={translate(busy ? 'trapsUi.saving' : 'trapsUi.save')}
          small
          disabled={busy}
          onPress={() => void save()}
        />
        {onCancel ? (
          <Button
            title={translate('trapsUi.cancelRun')}
            small
            variant="ghost"
            disabled={busy}
            onPress={onCancel}
          />
        ) : null}
      </Row>
    </View>
  );
}
