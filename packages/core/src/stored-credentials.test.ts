import { describe, expect, it } from 'vitest';
import { createNodeTransport } from '@mibbeacon/transport/node';
import type { SecretStore } from '@mibbeacon/transport';

import { AutomationStore } from './automation/store';
import { runMigrations } from './db/migrate';
import { ResolverSourceStore } from './db/resolver-store';

function setup() {
  const transport = createNodeTransport({ host: 'cli-local' });
  const db = transport.storage.open(':memory:');
  runMigrations(db);
  const values = new Map<string, string>();
  const secrets: SecretStore = {
    set: async (key, value) => void values.set(key, value),
    get: async (key) => values.get(key) ?? null,
    delete: async (key) => void values.delete(key),
    isEncrypted: () => true,
  };
  return { db, secrets };
}

describe('stored passwords and a changed destination', () => {
  it('requires a resolver source password again for another scheme, host, or port', async () => {
    const { db, secrets } = setup();
    const sources = new ResolverSourceStore(db, secrets, 'node');
    const config = {
      id: 'private',
      kind: 'http-template' as const,
      name: 'private',
      enabled: true,
      priority: 1,
      authKind: 'basic' as const,
      username: 'u',
      urlTemplate: 'https://trusted.example/@mib@',
    };
    await sources.create({
      config,
      secrets: { password: 'stored', headers: { 'X-Key': 'header' } },
    });
    for (const urlTemplate of [
      'http://trusted.example/@mib@',
      'https://other.example/@mib@',
      'https://trusted.example:8443/@mib@',
    ])
      await expect(
        sources.update('private', { config: { ...config, urlTemplate } }),
      ).rejects.toThrow('Enter its password');
    // Another path on the same server keeps them.
    await sources.update('private', {
      config: { ...config, urlTemplate: 'https://trusted.example:443/mibs/@mib@' },
    });
    // Both entered again, or removed.
    await sources.update('private', {
      config: { ...config, urlTemplate: 'https://other.example/@mib@' },
      secrets: { password: 'new' },
      clearSecrets: ['headers'],
    });
    db.close();
  });

  it('requires the SMTP password again for another server, port, or security', async () => {
    const { db, secrets } = setup();
    const store = new AutomationStore(db);
    const config = { host: 'mail.trusted', port: 465, secure: true, username: 'u' };
    const saved = await store.saveProfile(
      { kind: 'smtp', name: 'mail', config, secret: 'stored' },
      secrets,
    );
    const update = (patch: object, secret?: string) =>
      store.saveProfile(
        { id: saved.id, kind: 'smtp', name: 'mail', config: { ...config, ...patch }, secret },
        secrets,
      );
    for (const patch of [{ host: 'evil.example' }, { port: 25 }, { secure: false }])
      await expect(update(patch)).rejects.toThrow('Enter its password again');
    await expect(update({ username: 'other' })).resolves.toBeDefined();
    await expect(update({ host: 'other.example' }, 'again')).resolves.toBeDefined();
    db.close();
  });
});
