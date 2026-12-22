import { describe, expect, it } from 'vitest';
import type { AutomationProfile } from '@mibbeacon/core/client';
import { buildSmtpProfileDraft, EMPTY_SMTP_FORM, smtpFormFrom } from './profile-drafts';

describe('SMTP profile drafts', () => {
  it('sends every field delivery needs', () => {
    const draft = buildSmtpProfileDraft({
      ...EMPTY_SMTP_FORM,
      name: ' Ops ',
      host: ' smtp.example.test ',
      port: '465',
      secure: true,
      username: 'beacon@example.test',
      password: 'secret',
    });
    expect(draft).toMatchObject({
      kind: 'smtp',
      name: 'Ops',
      secret: 'secret',
      config: {
        host: 'smtp.example.test',
        port: 465,
        secure: true,
        username: 'beacon@example.test',
      },
    });
  });

  it('keeps the stored password and guards against stale edits when editing', () => {
    const existing = {
      id: 'p1',
      kind: 'smtp',
      name: 'Ops',
      enabled: false,
      updatedAt: 42,
      config: { host: 'smtp.example.test', port: 2525, secure: false, username: 'u' },
    } as unknown as AutomationProfile;
    const draft = buildSmtpProfileDraft(smtpFormFrom(existing), existing);
    expect(draft).not.toHaveProperty('secret');
    expect(draft).toMatchObject({
      id: 'p1',
      expectedUpdatedAt: 42,
      enabled: false,
      config: { port: 2525 },
    });
  });
});
