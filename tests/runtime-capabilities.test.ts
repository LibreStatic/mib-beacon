import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { capabilityLabel } from '../packages/app/src/capabilities';
import { buildEngineCapabilities } from '../packages/core/src/api/engine-api';
import type { RuntimeTransportHost } from '../packages/transport/src/types';

// Every file that creates a transport, with the host values it must inject.
const entrypoints: Record<string, string[]> = {
  'apps/desktop/src/main/index.ts': ["'desktop-embedded'"],
  'apps/mobile/App.tsx': ["Platform.OS === 'ios' ? 'ios' : 'android'"],
  'apps/server/src/server.ts': ["'desktop-daemon'"],
  'apps/server/src/workers/worker-process.ts': ["'appliance'"],
  'dev/audit/live-resolver-sources.ts': ["'cli-local'"],
};

/** State of each capability on a host whose transport provides every adapter. */
const matrix: Record<Exclude<RuntimeTransportHost, 'cli-remote'>, Record<string, string>> = {
  'desktop-embedded': {
    backgroundRuntime: 'requires-configuration',
    commandDirect: 'available',
    commandShell: 'unavailable',
    resolverWebDav: 'available',
    localFileWorkspace: 'available',
    applianceApi: 'unavailable',
    diagnosticsExport: 'available',
  },
  'desktop-daemon': {
    backgroundRuntime: 'available',
    commandDirect: 'available',
    commandShell: 'unavailable',
    resolverWebDav: 'available',
    localFileWorkspace: 'available',
    applianceApi: 'unavailable',
    diagnosticsExport: 'available',
  },
  'cli-local': {
    backgroundRuntime: 'requires-configuration',
    commandDirect: 'available',
    commandShell: 'unavailable',
    resolverWebDav: 'available',
    localFileWorkspace: 'available',
    applianceApi: 'unavailable',
    diagnosticsExport: 'available',
  },
  appliance: {
    backgroundRuntime: 'available',
    commandDirect: 'available',
    commandShell: 'available',
    resolverWebDav: 'available',
    localFileWorkspace: 'unavailable',
    applianceApi: 'available',
    diagnosticsExport: 'available',
  },
  android: {
    backgroundRuntime: 'requires-configuration',
    commandDirect: 'unavailable',
    commandShell: 'unavailable',
    resolverWebDav: 'unavailable',
    localFileWorkspace: 'available',
    applianceApi: 'unavailable',
    diagnosticsExport: 'available',
  },
  ios: {
    backgroundRuntime: 'unavailable',
    commandDirect: 'unavailable',
    commandShell: 'unavailable',
    resolverWebDav: 'unavailable',
    localFileWorkspace: 'available',
    applianceApi: 'unavailable',
    diagnosticsExport: 'available',
  },
};

describe('runtime capability entrypoint contract', () => {
  it('injects the intended host into every transport factory call', () => {
    for (const [path, hosts] of Object.entries(entrypoints)) {
      const source = readFileSync(path, 'utf8');
      const factoryCalls = [
        ...source.matchAll(/create(?:Node|ReactNative)Transport\(\{([^}]*)\}/gs),
      ];
      expect(factoryCalls.length, path).toBeGreaterThan(0);
      for (const [, args] of factoryCalls) {
        const host = /\bhost\s*:\s*([^,\n]+?)\s*(?:,|$)/.exec(args!.trim())?.[1];
        expect(hosts, path).toContain(host);
      }
    }
  });

  it('derives the capability matrix for every local runtime host', () => {
    const adapters = { commands: {}, email: {}, ssh: {}, sounds: {} } as never;
    for (const [host, expected] of Object.entries(matrix)) {
      const capabilities = buildEngineCapabilities(
        { ...(adapters as object), host: host as RuntimeTransportHost } as never,
        { commandActionsEnabled: true, shellActionsEnabled: true },
      );
      const states = Object.fromEntries(
        Object.keys(expected).map((key) => [
          key,
          (capabilities as unknown as Record<string, { state: string }>)[key]?.state,
        ]),
      );
      expect(states, host).toEqual(expected);
    }
  });

  it('reports nothing as available on a remote client before the appliance answers', () => {
    const { host, ...capabilities } = buildEngineCapabilities({ host: 'cli-remote' } as never);
    expect(host).toBe('cli-remote');
    for (const capability of Object.values(capabilities)) {
      expect(capability.state).toBe('unavailable');
    }
  });

  it('has a user-visible label for every capability key', () => {
    const { host: _host, ...capabilities } = buildEngineCapabilities({
      host: 'appliance',
    } as never);
    for (const key of Object.keys(capabilities)) {
      expect(capabilityLabel(key as never), key).not.toMatch(/^$/);
    }
  });
});
