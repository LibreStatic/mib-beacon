import { chmod, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolveServerSecretKey } from './secrets';

describe('server secret key resolution', () => {
  it('reads an owner-only key file and rejects insecure permissions', async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), 'mibbeacon-secrets-'));
    const filePath = path.join(directory, 'server.key');
    const key = randomBytes(32).toString('base64');
    try {
      await writeFile(filePath, `${key}\n`, { mode: 0o600 });
      await expect(
        resolveServerSecretKey({
          dataDir: directory,
          key: undefined,
          keyFile: filePath,
          allowGeneratedKey: false,
        }),
      ).resolves.toBe(key);
      await chmod(filePath, 0o640);
      await expect(
        resolveServerSecretKey({
          dataDir: directory,
          key: undefined,
          keyFile: filePath,
          allowGeneratedKey: false,
        }),
      ).rejects.toThrow(/owner/i);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('rejects ambiguous key sources instead of silently choosing one', async () => {
    await expect(
      resolveServerSecretKey({
        dataDir: '/tmp',
        key: randomBytes(32).toString('base64'),
        keyFile: '/tmp/server.key',
        allowGeneratedKey: false,
      }),
    ).rejects.toThrow(/one of/i);
  });
});
