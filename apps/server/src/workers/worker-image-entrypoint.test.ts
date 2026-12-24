import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const entrypointPath = fileURLToPath(new URL('./worker-image-entrypoint.mjs', import.meta.url));

describe('worker image entrypoint', () => {
  it('fails closed without reading or exposing bootstrap secrets', () => {
    const result = spawnSync(process.execPath, [entrypointPath, 'argv-secret'], {
      env: { ...process.env, MIB_BEACON_TENANT_KEY: 'env-secret' },
      encoding: 'utf8',
    });

    expect(result.error).toBeUndefined();
    expect(result.status).toBe(78);
    expect(result.stdout).toBe('');
    expect(result.stderr).toContain('fail-closed');
    expect(result.stderr).not.toContain('argv-secret');
    expect(result.stderr).not.toContain('env-secret');
  });
});
