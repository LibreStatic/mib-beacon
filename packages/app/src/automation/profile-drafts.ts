import type { AutomationProfile, AutomationProfileDraft } from '@mibbeacon/core/client';

export interface SmtpForm {
  name: string;
  host: string;
  port: string;
  secure: boolean;
  username: string;
  password: string;
  ca: string;
}

export const EMPTY_SMTP_FORM: SmtpForm = {
  name: '',
  host: '',
  port: '587',
  secure: false,
  username: '',
  password: '',
  ca: '',
};

export function smtpFormFrom(profile: AutomationProfile): SmtpForm {
  const text = (value: unknown) => (typeof value === 'string' ? value : '');
  return {
    name: profile.name,
    host: text(profile.config.host),
    port: typeof profile.config.port === 'number' ? String(profile.config.port) : '587',
    secure: profile.config.secure === true,
    username: text(profile.config.username),
    password: '',
    ca: text(profile.config.ca),
  };
}

/** The complete draft the engine validates; a blank password keeps the stored one. */
export function buildSmtpProfileDraft(
  form: SmtpForm,
  existing?: AutomationProfile | null,
): AutomationProfileDraft {
  return {
    ...(existing ? { id: existing.id, expectedUpdatedAt: existing.updatedAt } : {}),
    kind: 'smtp',
    name: form.name.trim(),
    config: {
      host: form.host.trim(),
      port: Number(form.port),
      secure: form.secure,
      username: form.username.trim(),
      ...(form.ca.trim() ? { ca: form.ca.trim() } : {}),
    },
    ...(form.password ? { secret: form.password } : {}),
    enabled: existing?.enabled ?? true,
  };
}
