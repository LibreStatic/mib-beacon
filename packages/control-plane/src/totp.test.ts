import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { decryptTotpSecret, encryptTotpSecret, generateTotpSecret, hashRecoveryCode, totpCode, verifyRecoveryCode, verifyTotpCode } from './totp';

describe('control-plane TOTP', () => {
  it('encrypts seeds, accepts a bounded time window, and prevents replay', () => {
    const key = randomBytes(32);
    const secret = generateTotpSecret();
    const encrypted = encryptTotpSecret(secret, key, 100);
    expect(decryptTotpSecret(encrypted.ciphertext, key)).toBe(secret);
    const now = 1_710_000_000_000;
    const code = totpCode(secret, now);
    const accepted = verifyTotpCode(secret, code, now);
    expect(accepted.accepted).toBe(true);
    expect(verifyTotpCode(secret, code, now, accepted.acceptedStep!)).toEqual({ accepted: false });
    expect(verifyTotpCode(secret, code, now + 5 * 60_000)).toEqual({ accepted: false });
  });

  it('hashes recovery codes with single-use-ready records', () => {
    const record = hashRecoveryCode('ABCD-EFGH');
    expect(record.digest).toMatch(/^[a-f0-9]{64}$/);
    expect(verifyRecoveryCode('abcd efgh', record)).toBe(true);
    expect(verifyRecoveryCode('wrong', record)).toBe(false);
  });
});
