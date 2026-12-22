import { describe, expect, it } from 'vitest';
import { createInMemorySecretStore } from './secrets';
import { createNodeSshFileClient, validateSshPathOptions } from './ssh';

describe('node SSH file client', () => {
  it('refuses plaintext SecretStores before opening a socket', async () => {
    const client = createNodeSshFileClient({ secrets: createInMemorySecretStore() });
    await expect(
      client.listSftp({
        host: '127.0.0.1',
        username: 'test',
        credentialRef: 'ssh/password',
        credentialKind: 'password',
        hostKeySha256: 'fingerprint',
        root: '/mibs',
      }),
    ).rejects.toThrow('Encrypted SSH credential storage');
  });

  it('never accepts an unsafe path before connecting', async () => {
    const client = createNodeSshFileClient({ secrets: createInMemorySecretStore() });
    await expect(
      client.readScp({
        host: '127.0.0.1',
        username: 'test',
        credentialRef: 'ssh/password',
        credentialKind: 'password',
        path: '/safe/%2e%2e/secret',
      }),
    ).rejects.toThrow('Invalid SSH path');
  });

  it('resolves relative file paths under the configured root and rejects absolute escapes', () => {
    expect(() =>
      validateSshPathOptions({
        host: '127.0.0.1',
        username: 'test',
        credentialRef: 'ssh/password',
        credentialKind: 'password',
        root: '/mibs',
        path: 'IF-MIB.mib',
      }),
    ).not.toThrow();
    expect(() =>
      validateSshPathOptions({
        host: '127.0.0.1',
        username: 'test',
        credentialRef: 'ssh/password',
        credentialKind: 'password',
        root: '/mibs',
        path: '/etc/passwd',
      }),
    ).toThrow(/escapes configured root/);
  });
});
