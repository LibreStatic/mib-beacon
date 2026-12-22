import { build } from 'esbuild';

// Native Node addons must remain runtime dependencies. Bundling their JS
// loaders moves __dirname into dist/, where node-gyp-build can no longer find
// the package's prebuilt binary (for example argon2/prebuilds/linux-x64).
const nativeExternals = ['argon2', 'cpu-features'];

await build({
  entryPoints: ['src/server.ts'],
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  external: nativeExternals,
  define: {
    'import.meta.dirname': '__dirname',
    // node-client keeps an ESM/tsx fallback for source development, but the
    // CJS artifact always resolves the sibling bundled worker via __dirname.
    'import.meta.url': 'undefined',
  },
  outfile: 'dist/server.cjs',
});

await build({
  entryPoints: ['../../packages/smi/src/worker/node-worker.ts'],
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  outfile: 'dist/node-worker.cjs',
});

await build({
  entryPoints: ['src/workers/worker-process.ts'],
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  external: nativeExternals,
  outfile: 'dist/worker-process.cjs',
});

// Backup, restore, and upgrade command line, run inside the control container.
await build({
  entryPoints: ['src/cli/main.ts'],
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  external: nativeExternals,
  define: { 'import.meta.dirname': '__dirname', 'import.meta.url': 'undefined' },
  outfile: 'dist/cli.cjs',
});
