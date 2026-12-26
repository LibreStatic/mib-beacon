import { Directory, File, Paths } from 'expo-file-system';

const SHARED_FILE_LIFETIME_MS = 60 * 60 * 1000;

let shareCount = 0;

/** Deletes the folders of earlier shares. A failure here must never block a new share. */
function removeExpiredShares(root: Directory, now: number): void {
  try {
    for (const entry of root.list()) {
      // The folder name starts with the time of the share.
      const sharedAt = Number.parseInt(entry.name, 10);
      if (Number.isFinite(sharedAt) && now - sharedAt <= SHARED_FILE_LIFETIME_MS) continue;
      try {
        entry.delete();
      } catch {
        // The next share tries again.
      }
    }
  } catch {
    // The system can clear the cache at any time.
  }
}

/**
 * Creates an empty cache file for the system share sheet.
 *
 * Do not delete the file when `Sharing.shareAsync` resolves: that only means the user came back
 * from the share sheet, and the chosen app can still read the file in the background. Each share
 * gets its own folder, so a second one with the same name cannot replace a file that is in use.
 * A share removes the folders that are more than an hour old.
 */
export function createSharedFile(fileName: string, now = Date.now()): File {
  const root = new Directory(Paths.cache, 'shared-files');
  root.create({ intermediates: true, idempotent: true });
  removeExpiredShares(root, now);
  const folder = new Directory(root, `${now}-${++shareCount}`);
  folder.create({ intermediates: true, idempotent: true });
  const file = new File(folder, fileName);
  file.create({ overwrite: true });
  return file;
}
