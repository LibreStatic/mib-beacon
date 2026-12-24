import { afterEach, describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { strFromU8, unzipSync } from 'fflate';
import { createNodeTransport } from '@mibbeacon/transport/node';
import { createEngine } from '../engine';
import { dispatchEngineCall } from '../bridge';

const cleanup: (() => Promise<unknown>)[] = [];
afterEach(async () => {
  for (const step of cleanup.splice(0).reverse()) await step();
});

async function start() {
  const directory = await mkdtemp(join(tmpdir(), 'mibbeacon-diagnostics-engine-'));
  cleanup.push(() => rm(directory, { recursive: true, force: true }));
  const values = new Map<string, string>();
  const secrets = {
    set: async (key: string, value: string) => void values.set(key, value),
    get: async (key: string) => values.get(key) ?? null,
    delete: async (key: string) => void values.delete(key),
    isEncrypted: () => true,
  };
  const engine = createEngine(
    createNodeTransport({ host: 'cli-local', dataDir: directory, secrets }),
    { dbPath: join(directory, 'mibbeacon.db') },
  );
  await engine.agents.create({
    profile: { name: 'lab-router-7', host: 'labrouter7', version: 'v2c' },
    secrets: { community: 'zebrafish' },
  });
  return { engine, directory };
}

async function unzip(directory: string, fileName: string): Promise<string> {
  const files = unzipSync(new Uint8Array(await readFile(join(directory, fileName))));
  return Object.entries(files)
    .map(([name, bytes]) => `== ${name}\n${strFromU8(bytes)}`)
    .join('\n');
}

const NOTE =
  'Fails with: snmpwalk -v3 -u admin -A AuthPass99 -X PrivPass99 core-sw1.corp.local ; ' +
  '{"community":"S3cr3t"} ; https://nms.corp.local/api?access_token=TOK123 ; ' +
  'the agent answered zebrafish from labrouter7';

describe('diagnostics through the engine', () => {
  it('shows the exact redacted content and exports only that', async () => {
    const { engine, directory } = await start();
    const preview = await engine.diagnostics.preview({
      userNote: NOTE,
      appSettings: { locale: 'es', densityMode: 'compact', unknownSetting: 'zebrafish' },
    });
    for (const secret of ['AuthPass99', 'PrivPass99', 'core-sw1', 'S3cr3t', 'nms.corp', 'TOK123'])
      expect(preview.userNote).not.toContain(secret);
    expect(preview.userNote).not.toContain('zebrafish');
    expect(preview.userNote).not.toContain('labrouter7');

    const system = preview.sections.find(({ id }) => id === 'system')!;
    expect(system.content).toContain('"host": "cli-local"');
    const settings = preview.sections.find(({ id }) => id === 'settings-redacted')!;
    expect(JSON.parse(settings.content).app).toEqual({ locale: 'es', densityMode: 'compact' });

    // Data that appears after the preview (here: a second agent) must not reach the archive.
    await engine.agents.create({
      profile: { name: 'late', host: '192.0.2.9', version: 'v2c' },
      secrets: { community: 'another-one' },
    });
    const artifact = await engine.diagnostics.create({
      previewRevision: preview.revision,
      include: preview.sections.map(({ id }) => id),
    });
    const archive = await unzip(directory, artifact.fileName);
    for (const section of preview.sections) expect(archive).toContain(section.content);
    expect(archive).toContain(preview.userNote!);
    expect(archive).not.toContain('zebrafish');
    expect(archive).not.toContain('AuthPass99');

    await expect(
      engine.diagnostics.create({
        previewRevision: preview.revision,
        include: ['system'],
        userNote: 'added later: community S3cr3t',
      }),
    ).rejects.toThrow(/preview the bundle again/);

    await engine.diagnostics.dispose(artifact.id);
    expect(existsSync(join(directory, artifact.fileName))).toBe(false);
  });

  it('ignores a bridge client that asks to preserve secrets', async () => {
    const { engine } = await start();
    const result = await dispatchEngineCall(engine, 'diagnostics.preview', [
      { redaction: { preserve: { secret: true, command: true } }, userNote: 'community=S3cr3t' },
    ]);
    expect(JSON.stringify(result)).toContain('community=[REDACTED:secret]');
    expect(JSON.stringify(result)).not.toContain('S3cr3t');
  });
});
