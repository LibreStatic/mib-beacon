import { describe, expect, it } from 'vitest';
import { hashPassword, validatePasswordInput, verifyPassword } from './passwords';

describe('control-plane passwords', () => {
  it('enforces bounded length and verifies Argon2id hashes', async () => {
    expect(() => validatePasswordInput('short')).toThrow(/at least 12/);
    const record = await hashPassword('correct horse battery staple');
    expect(record.hash).toMatch(/^\$argon2id\$/);
    await expect(verifyPassword('correct horse battery staple', record.hash)).resolves.toBe(true);
    await expect(verifyPassword('wrong password', record.hash)).resolves.toBe(false);
  });
});
