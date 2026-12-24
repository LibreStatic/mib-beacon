import type { FileStore, StorageAdapter } from '@mibbeacon/transport';
import type { MibStore } from '@mibbeacon/smi';
import { contentAddress } from './content-address';

export async function persistMibCatalog(
  db: StorageAdapter,
  files: FileStore,
  store: MibStore,
  now: () => number = Date.now,
): Promise<void> {
  const directory = files.join(files.dataDir(), 'mibs');
  const loaded = store.userSourceDocuments();
  const names = new Set(loaded.map((document) => document.name));
  // Documents that failed to restore stay in the database instead of being deleted.
  const unrestored = store.unrestoredDocuments().map((document) => {
    let name = document.name;
    for (let suffix = 1; names.has(name); suffix += 1) name = `${document.name}~${suffix}`;
    names.add(name);
    return { name, content: document.content };
  });
  const documents = [...loaded, ...unrestored].map((document) => ({
    ...document,
    contentKey: contentAddress(document.content),
  }));
  await files.ensureDir(directory);
  await Promise.all(
    documents.map(async ({ contentKey, content }) => {
      const path = files.join(directory, `${contentKey}.mib`);
      if (!(await files.exists(path))) await files.writeText(path, content);
    }),
  );
  db.transaction(() => {
    db.run('DELETE FROM mib_modules');
    for (const document of documents) {
      db.run(
        'INSERT INTO mib_modules (name, content, content_key, loaded_at) VALUES (?, ?, ?, ?)',
        [document.name, document.content, document.contentKey, now()],
      );
    }
  });
}
