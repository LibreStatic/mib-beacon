import { Directory, File, Paths } from 'expo-file-system';

const SHARED_FILE_LIFETIME_MS = 60 * 60 * 1000;

function sharedDirectory(): Directory {
  return new Directory(Paths.cache, 'shared-files');
}

/** Deletes files from earlier shares. A failure here must never block a new share. */
function removeExpiredSharedFiles(directory: Directory, now: number): void {
  for (const entry of directory.list()) {
    try {
      if (!(entry instanceof File)) continue;
      const modified = entry.modificationTime;
      if (modified !== null && now - modified > SHARED_FILE_LIFETIME_MS) entry.delete();
    } catch {
      // The system can clear the cache at any time.
    }
  }
}

/**
 * Creates an empty cache file for the system share sheet.
 *
 * Do not delete the file when `Sharing.shareAsync` resolves: on Android it resolves when the
 * chooser closes, which can be before the chosen app opens the file. Files stay for an hour and
 * a later share removes them.
 */
export function createSharedFile(fileName: string, now = Date.now()): File {
  const directory = sharedDirectory();
  directory.create({ intermediates: true, idempotent: true });
  removeExpiredSharedFiles(directory, now);
  const file = new File(directory, fileName);
  if (file.exists) file.delete();
  file.create();
  return file;
}
