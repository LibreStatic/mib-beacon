import { describe, expect, it } from 'vitest';

import { redactDiagnostics } from './redaction';

describe('secrets written as prose or with a known prefix', () => {
  it.each([
    ['community rejected: topsecretcomm', 'topsecretcomm'],
    ['auth key hunterkey is bad', 'hunterkey'],
    ['auth_password hunterkey', 'hunterkey'],
    ['community tigerlily rejected by agent', 'tigerlily'],
    ['wrong community (topsecretcomm)', 'topsecretcomm'],
    ['auth key S3cretKey9 is bad', 'S3cretKey9'],
    ['priv key S3cretKey9 refused', 'S3cretKey9'],
    ['engine auth_password my-secret-1', 'my-secret-1'],
    ['passphrase: correct horse battery staple', 'horse'],
    ['passphrase: correct horse battery staple', 'staple'],
    ['token glpat-abcdefghijklmnopqrst used', 'abcdefghij'],
    ['AGE-SECRET-KEY-1QQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQ', 'QQQQQQQQ'],
    ['using mib_sa_AbCdEfGhIjKlMnOpQrStUvWxYz0123456789-_abcde for the call', 'AbCdEfGh'],
  ])('redacts %s', (input, secret) => {
    expect(redactDiagnostics(input).value).not.toContain(secret);
  });

  it('keeps ordinary prose', () => {
    for (const text of ['The community string was rejected', 'the auth key is missing'])
      expect(redactDiagnostics(text).value).toBe(text);
  });
});
