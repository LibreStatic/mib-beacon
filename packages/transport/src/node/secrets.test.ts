import { chmod, mkdtemp, readdir, rm, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createPersistentSecretStore, type SecretCodec } from './secrets';

const codec: SecretCodec = {
  isEncrypted: () => true,
  encrypt: (value) => Buffer.from(value).toString('base64'),
  decrypt: (value) => Buffer.from(value, 'base64').toString(),
};

describe('persistent secret store after a failed write', () => {
  it('keeps accepting writes and never exposes an unsaved value', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'mibbeacon-secrets-'));
    const filePath = join(directory, 'secrets.json');
    const store = createPersistentSecretStore({ filePath, codec });
    await store.set('first', 'one');

    // A directory in place of the file makes the atomic rename fail.
    await rm(filePath);
    await mkdir(join(filePath, 'occupied'), { recursive: true });
    await expect(store.set('second', 'two')).rejects.toThrow();
    await expect(store.get('second')).resolves.toBeNull();
    expect((await readdir(directory)).filter((name) => name.endsWith('.tmp'))).toEqual([]);

    await rm(filePath, { recursive: true });
    await store.set('third', 'three');
    await expect(store.get('third')).resolves.toBe('three');
    await expect(store.get('first')).resolves.toBe('one');
    await chmod(directory, 0o700);
    await rm(directory, { recursive: true, force: true });
  });
});
