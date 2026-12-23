// `visual:test` compares against the committed baselines and never writes them;
// `visual:update` rewrites them. Both render inside one pinned container image so that
// fonts and rasterisation are identical on every host and in CI.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = resolve(import.meta.dirname, '../..');

function run(command, args) {
  const result = spawnSync(command, args, { cwd: ROOT, stdio: 'inherit' });
  if (result.error) throw result.error;
  return result.status ?? 1;
}

export function buildBundle() {
  const status = run('pnpm', [
    '--filter',
    '@mibbeacon/server',
    'exec',
    'vite',
    'build',
    '--outDir',
    resolve(ROOT, 'dev/visual/.web'),
    '--emptyOutDir',
  ]);
  if (status !== 0) process.exit(status);
}

/** The image tag follows the installed Playwright version, so the two cannot drift. */
export function playwrightImage() {
  const { version } = JSON.parse(
    readFileSync(resolve(ROOT, 'node_modules/@playwright/test/package.json'), 'utf8'),
  );
  return `mcr.microsoft.com/playwright:v${version}-noble`;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [mode, ...extra] = process.argv.slice(2);
  if (mode !== 'test' && mode !== 'update') throw new Error('Usage: run.mjs <test|update>');
  buildBundle();
  process.exit(
    run('docker', [
      'run',
      '--rm',
      '--init',
      '--ipc=host',
      '--network',
      'none',
      '--user',
      `${process.getuid()}:${process.getgid()}`,
      '--env',
      'HOME=/tmp',
      '--env',
      'CI',
      '--env',
      'TZ=UTC',
      '--volume',
      `${ROOT}:/work`,
      '--workdir',
      '/work',
      playwrightImage(),
      'node',
      'node_modules/@playwright/test/cli.js',
      'test',
      ...(mode === 'update' ? ['--update-snapshots=all'] : []),
      ...extra,
    ]),
  );
}
