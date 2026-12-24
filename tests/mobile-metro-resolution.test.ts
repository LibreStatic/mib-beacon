import { existsSync, lstatSync, readFileSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Release builds are the only step that bundles the mobile app, so resolution
 * mistakes would otherwise surface there or as a blank screen on the device.
 * Runs Metro's own resolver with the real config; a full bundle is too slow here.
 */
const root = realpathSync(fileURLToPath(new URL('..', import.meta.url)));
const mobileRequire = createRequire(join(root, 'apps/mobile/package.json'));
const metroConfigRequire = createRequire(mobileRequire.resolve('expo/metro-config'));

type Resolution = { type: string; filePath?: string };
type Resolver = (context: object, moduleName: string, platform: string) => Resolution;

const { resolver } = mobileRequire('./metro.config.js') as {
  resolver: Record<string, unknown> & { resolveRequest?: Resolver };
};
const { resolve: metroResolve } = metroConfigRequire('@expo/metro/metro-resolver') as {
  resolve: Resolver;
};

const readPackage = (path: string) =>
  existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : null;

function resolveFrom(origin: string, moduleName: string, platform: string): string | undefined {
  const context = {
    ...resolver,
    allowHaste: false,
    assetExts: new Set(resolver.assetExts as string[]),
    customResolverOptions: {},
    dev: false,
    isESMImport: true,
    mainFields: resolver.resolverMainFields,
    originModulePath: join(root, origin),
    preferNativePlatform: true,
    doesFileExist: (path: string) => existsSync(path) && lstatSync(realpathSync(path)).isFile(),
    fileSystemLookup: (path: string) => {
      if (!existsSync(path)) return { exists: false };
      const realPath = realpathSync(path);
      return { exists: true, realPath, type: lstatSync(realPath).isDirectory() ? 'd' : 'f' };
    },
    getPackage: readPackage,
    getPackageForModule: (path: string) => {
      for (let folder = path; folder !== dirname(folder); folder = dirname(folder)) {
        const packageJson = readPackage(join(folder, 'package.json'));
        if (packageJson)
          return {
            packageJson,
            rootPath: folder,
            packageRelativePath: path.slice(folder.length + 1),
          };
      }
      return null;
    },
    redirectModulePath: (path: string) => path,
    resolveAsset: () => undefined,
    resolveHasteModule: () => undefined,
    resolveHastePackage: () => undefined,
    unstable_logWarning: () => undefined,
    resolveRequest: metroResolve,
  };
  return (resolver.resolveRequest ?? metroResolve)(context, moduleName, platform).filePath;
}

describe.each(['android', 'ios'])('mobile Metro resolution on %s', (platform) => {
  it('finds workspace packages linked only inside the package that uses them', () => {
    expect(
      resolveFrom('packages/app/src/appliance-client.ts', '@mibbeacon/appliance-client', platform),
    ).toBe(join(root, 'packages/appliance-client/src/index.ts'));
  });

  it('honours nested dependency versions over the hoisted ones', () => {
    const origin = 'node_modules/whatwg-url-without-unicode/lib/URL.js';
    const expected = createRequire(join(root, origin)).resolve('webidl-conversions');
    expect(resolveFrom(origin, 'webidl-conversions', platform)).toBe(expected);
  });

  it.each([
    ['packages/core/src/engine.ts', '@mibbeacon/smi/node'],
    ['packages/app/src/file-import.ts', '../../smi/src/worker/web-client'],
  ])('replaces the parser client imported by %s', (origin, moduleName) => {
    expect(readFileSync(join(root, origin), 'utf8')).toContain(`import('${moduleName}')`);
    expect(resolveFrom(origin, moduleName, platform)).toBe(
      join(root, 'apps/mobile/shims/empty.js'),
    );
  });
});
