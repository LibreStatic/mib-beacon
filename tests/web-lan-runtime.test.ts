import { readFileSync, readlinkSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

function read(path: string): string {
  return readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
}

describe('web LAN runtime', () => {
  it('documents web LAN as a runtime kind with Compose lifecycle commands', () => {
    const readme = read('README.md');

    expect(readme).toContain('## Runtime kinds');
    expect(readme).toContain('Web LAN');
    expect(readme).toContain('docker compose -f compose.yml up -d --build');
    expect(readme).toContain('docker compose -f compose.yml logs -f mibbeacon-server');
    expect(readme).toContain('docker compose -f compose.yml down');
    expect(readme).not.toContain('no authentication');
  });

  it('uses a dedicated bridge network and explicit published ports for SNMP/HTTP', () => {
    const compose = read('compose.yml');

    expect(compose).toContain('mibbeacon-server:');
    expect(compose).not.toContain('network_mode: host');
    expect(compose).toContain('mibbeacon-workers');
    expect(compose).toContain('ports:');
    expect(compose).toContain('MIB_BEACON_SERVER_HOST: 0.0.0.0');
    expect(compose).toContain('MIB_BEACON_SERVER_PORT: ${MIB_BEACON_SERVER_PORT:-8899}');
    expect(compose).toContain('MIB_BEACON_SERVER_DATA: /data');
    expect(compose).toContain('mibbeacon-server-data:/data');
    expect(compose).toContain('healthcheck:');
    expect(compose).toContain('no-new-privileges:true');
  });

  it('documents the explicit Docker network and host trust boundary', () => {
    const readme = read('README.md');

    expect(readme).toContain('its own bridge network');
    expect(readme).toContain('rootful Docker socket is equivalent to root');
    expect(readme).toContain('The server publishes TCP 8899');
    expect(readme).toContain('Linux');
  });

  it('keeps the legacy Docker Compose filename as a link to the canonical file', () => {
    expect(readlinkSync(new URL('../docker-compose.yml', import.meta.url))).toBe('compose.yml');
  });

  it('builds the web and Node bundles and runs the container as a non-root user', () => {
    const dockerfile = read('apps/server/Dockerfile');
    const serverPackage = JSON.parse(read('apps/server/package.json')) as {
      scripts?: Record<string, string>;
    };

    expect(serverPackage.scripts?.build).toContain('build:web');
    expect(serverPackage.scripts?.build).toContain('build:server');
    expect(serverPackage.scripts?.['build:server']).toContain('--format=cjs');
    expect(serverPackage.scripts?.['build:server']).not.toContain('--external:');
    expect(dockerfile).toContain('COPY tsconfig.base.json ./');
    expect(dockerfile).toContain('pnpm --filter @mibbeacon/server build');
    expect(dockerfile).not.toContain('pnpm --offline');
    expect(dockerfile).toContain('USER node');
    expect(dockerfile).toContain('HEALTHCHECK');
    expect(dockerfile).toContain('CMD ["node", "dist/server.cjs"]');
  });

  it('provides the Node-style global expected by React Native animation internals', () => {
    const serverVite = read('apps/server/vite.config.ts');
    const desktopVite = read('apps/desktop/electron.vite.config.ts');

    expect(serverVite).toContain("global: 'globalThis'");
    expect(desktopVite).toContain("global: 'globalThis'");
  });

  it('allows the React Native web root to shrink within tablet viewports', () => {
    const indexHtml = read('apps/server/src/web/index.html');

    expect(indexHtml).toMatch(/#app-root\s*\{[^}]*min-width:\s*0;/s);
  });
});
