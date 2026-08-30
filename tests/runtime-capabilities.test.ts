import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { capabilityLabel } from '../packages/app/src/capabilities';

const entrypoints = [
  'apps/desktop/src/main/index.ts',
  'apps/mobile/App.tsx',
  'apps/server/src/server.ts',
  'dev/audit/live-resolver-sources.ts',
] as const;

describe('runtime capability entrypoint contract', () => {
  it('injects an explicit host into every transport factory call', () => {
    for (const relativePath of entrypoints) {
      const source = readFileSync(relativePath, 'utf8');
      const factoryCalls = [...source.matchAll(/create(?:Node|ReactNative)Transport\(([^)]*)\)/gs)];
      expect(factoryCalls.length, relativePath).toBeGreaterThan(0);
      for (const [, args] of factoryCalls) expect(args, relativePath).toMatch(/\bhost\s*:/);
    }
  });

  it('has a user-visible label for every capability key', () => {
    const keys = [
      'trapReceive',
      'backgroundRuntime',
      'commandDirect',
      'commandShell',
      'smtp',
      'trapForward',
      'resolverSsh',
      'resolverWebDav',
      'localFileWorkspace',
      'applianceApi',
      'diagnosticsExport',
    ] as const;
    for (const key of keys) expect(capabilityLabel(key)).not.toMatch(/^$/);
  });
});
