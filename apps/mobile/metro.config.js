// Metro config: monorepo-aware + Node-builtin aliasing so node-net-snmp's
// internal require('dgram')/require('crypto')/... resolve to React Native
// equivalents. See docs/plans/01-architecture.md §Metro aliasing.
const { getDefaultConfig } = require('expo/metro-config');
const path = require('node:path');

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);

// Watch the whole monorepo and resolve hoisted deps from the root. Hierarchical
// lookup stays on: workspace packages own nested links (@mibbeacon/*), and hoisting
// nests conflicting versions (whatwg-url-without-unicode needs its own
// webidl-conversions 5; the hoisted 8 needs SharedArrayBuffer, which Hermes lacks).
config.watchFolders = [workspaceRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(workspaceRoot, 'node_modules'),
];

// Codex/subagent orchestration may create and remove these workspace-local
// directories while Metro is running. The fallback watcher treats a directory
// disappearing between crawl and watch registration as fatal, so keep
// transient orchestration state outside the mobile source graph entirely.
const transientAgentDirectories = /(^|[\\/])\.(?:agents|codex)(?:[\\/].*)?$/;
config.resolver.blockList = [
  ...(Array.isArray(config.resolver.blockList)
    ? config.resolver.blockList
    : config.resolver.blockList
      ? [config.resolver.blockList]
      : []),
  transientAgentDirectories,
];

// Map Node core modules used by net-snmp to RN backends / polyfills.
const empty = path.resolve(projectRoot, 'shims/empty.js');
config.resolver.extraNodeModules = {
  // dgram -> a shim that auto-binds react-native-udp sockets on first send
  // (Node dgram behavior), which node-net-snmp relies on. See shims/dgram.js.
  dgram: path.resolve(projectRoot, 'shims/dgram.js'),
  net: require.resolve('react-native-tcp-socket'),
  tls: require.resolve('react-native-tcp-socket'),
  crypto: require.resolve('react-native-quick-crypto'),
  buffer: require.resolve('buffer'),
  stream: require.resolve('readable-stream'),
  events: require.resolve('events'),
  assert: require.resolve('assert'),
  util: require.resolve('util'),
  // net-snmp's MIB module reader pulls fs/path; not used on mobile in the spike.
  fs: empty,
  path: empty,
};

// Metro bundles dynamic imports even when a runtime guard never reaches them.
// These MIB parser clients need node:worker_threads or a Web Worker
// (import.meta), so replace them on native; the engine parses in process there.
const smiSource = path.resolve(workspaceRoot, 'packages/smi/src');
const desktopOnlyModules = new Set([
  path.join(smiSource, 'node.ts'),
  path.join(smiSource, 'worker/web-client.ts'),
]);
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const resolution = context.resolveRequest(context, moduleName, platform);
  return resolution.type === 'sourceFile' && desktopOnlyModules.has(resolution.filePath)
    ? { type: 'sourceFile', filePath: empty }
    : resolution;
};

module.exports = config;
