import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { mkdtempSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createNodeTransport } from '@mibbeacon/transport/node';
import { createEngine } from '../engine';
import { runMigrations } from '../db/migrate';
import { AutomationStore } from './store';

async function eventually(read: () => Promise<boolean>, timeoutMs = 1_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await read()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error('condition did not become true before timeout');
}

describe('Engine automation runtime', () => {
  it('starts the bounded scheduler, executes persisted work, and shuts it down', async () => {
    const dataDir = mkdtempSync(join(tmpdir(), 'mibbeacon-automation-'));
    const dbPath = join(dataDir, 'mibbeacon.db');
    const transport = createNodeTransport({ host: 'cli-local', dataDir });
    const seedDb = transport.storage.open(dbPath);
    runMigrations(seedDb);
    new AutomationStore(seedDb, () => 1_000).enqueue({
      id: 'persisted-run',
      trigger: { kind: 'watch-transition', watchId: 'watch-1', transition: 'entered' },
      actionId: 'notify-1',
      actionKind: 'notify',
      actionOrdinal: 0,
      snapshot: { title: 'test', body: 'body' },
      now: 1_000,
    });
    seedDb.close();

    const executed: string[] = [];
    const engine = createEngine(transport, {
      dbPath,
      automation: {
        enabled: true,
        owner: 'integration-engine',
        intervalMs: 50,
        now: () => 1_000,
        executor: {
          execute: async (run) => {
            executed.push(run.id);
            return { state: 'succeeded' };
          },
        },
      },
    });

    await eventually(
      async () => (await engine.automation.runs.get('persisted-run'))?.state === 'succeeded',
    );
    expect(executed).toEqual(['persisted-run']);
    await engine.system.shutdown();
    await engine.system.shutdown();

    const verifyDb = transport.storage.open(dbPath);
    expect(new AutomationStore(verifyDb).get('persisted-run')?.state).toBe('succeeded');
    verifyDb.close();
  });
});
