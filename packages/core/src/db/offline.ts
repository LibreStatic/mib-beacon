/**
 * Maintenance access to a stored engine database. Nothing here starts an engine, so no
 * scheduler, poller or health check can act on the data while it is being checked.
 */
import { AutomationStore } from '../automation/store';
import type { StorageFactory } from '@mibbeacon/transport';
import { runMigrations } from './migrate';

export interface PrepareStoredDatabaseOptions {
  /** The data is a copy from the past: queued work may already have been carried out. */
  holdQueuedRuns?: boolean;
}

/** Holds the unfinished runs of a database without migrating it, e.g. before a rollback. */
export function holdStoredRuns(storage: StorageFactory, dbPath: string): number {
  const db = storage.open(dbPath);
  try {
    const table = db.get("SELECT 1 FROM sqlite_master WHERE name = 'automation_runs'");
    return table ? new AutomationStore(db).holdUnfinishedRuns() : 0;
  } finally {
    db.close();
  }
}

export function prepareStoredDatabase(
  storage: StorageFactory,
  dbPath: string,
  options: PrepareStoredDatabaseOptions = {},
): void {
  const db = storage.open(dbPath);
  try {
    runMigrations(db);
    if (options.holdQueuedRuns) new AutomationStore(db).holdUnfinishedRuns();
  } finally {
    db.close();
  }
}
