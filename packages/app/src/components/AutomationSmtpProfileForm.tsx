import { useState } from 'react';
import { View } from 'react-native';
import type { AutomationProfile, EngineAPI } from '@mibbeacon/core/client';
import { Button, Chip, Field, Label, Row } from '@mibbeacon/ui';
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
}: {
  engine: EngineAPI;
  existing?: AutomationProfile | null;
  onSaved: (profile: AutomationProfile) => void;
  onCancel?: () => void;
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
    setError(null);
    try {
      const saved = await engine.automation.profiles.save(buildSmtpProfileDraft(form, existing));
      patch({ password: '' });
      onSaved(saved);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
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
      <Label tone="dim" size={11}>
        {translate('trapsUi.smtpTls')}
      </Label>
      <Row style={{ flexWrap: 'wrap' }}>
        <Chip
          label={translate('trapsUi.smtpStartTls')}
          active={!form.secure}
          onPress={() => patch({ secure: false, port: form.port === '465' ? '587' : form.port })}
        />
        <Chip
          label={translate('trapsUi.smtpImplicit')}
          active={form.secure}
          onPress={() => patch({ secure: true, port: form.port === '587' ? '465' : form.port })}
        />
      </Row>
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
