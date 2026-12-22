import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = dirname(fileURLToPath(import.meta.url));

/**
 * Pure-TS packages that run under Node (anchored to this file so per-package
 * `vitest run` works too). Later phases add their packages here:
 *  - packages/resolver (plan 06)
 *  - packages/ui (plan 22, pure TS motion tokens)
 * packages/app stays out because its tests pull in React Native entrypoints.
 */
export default defineConfig({
  test: {
    projects: [
      join(root, 'packages/transport'),
      join(root, 'packages/core'),
      join(root, 'packages/smi'),
      join(root, 'packages/resolver'),
      join(root, 'packages/control-plane'),
      join(root, 'packages/appliance-client'),
      join(root, 'packages/ui'),
      join(root, 'packages/app'),
      join(root, 'apps/server'),
      join(root, 'tests'),
    ],
  },
});
