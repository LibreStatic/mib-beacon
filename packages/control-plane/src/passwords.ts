import argon2 from 'argon2';

export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 256;
export const PASSWORD_MAX_BYTES = 1 * 1024 * 1024;

/** Calibrated, explicit parameters stored alongside the hash for upgrades. */
export const PASSWORD_ARGON2_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
} as const;

export interface PasswordHashRecord {
  hash: string;
  parameters: typeof PASSWORD_ARGON2_OPTIONS;
}

export function validatePasswordInput(password: string): void {
  if (typeof password !== 'string') throw new Error('Password must be text.');
  if (password.length < PASSWORD_MIN_LENGTH) throw new Error(`Password must be at least ${PASSWORD_MIN_LENGTH} characters.`);
  if (password.length > PASSWORD_MAX_LENGTH) throw new Error(`Password must be at most ${PASSWORD_MAX_LENGTH} characters.`);
  if (Buffer.byteLength(password, 'utf8') > PASSWORD_MAX_BYTES) throw new Error('Password request is too large.');
}

export async function hashPassword(password: string): Promise<PasswordHashRecord> {
  validatePasswordInput(password);
  const hash = await argon2.hash(password, PASSWORD_ARGON2_OPTIONS);
  return { hash, parameters: PASSWORD_ARGON2_OPTIONS };
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  if (typeof password !== 'string' || typeof hash !== 'string') return false;
  if (password.length > PASSWORD_MAX_LENGTH || Buffer.byteLength(password, 'utf8') > PASSWORD_MAX_BYTES) return false;
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
}
