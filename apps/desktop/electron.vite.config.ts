import { defineConfig } from 'electron-vite';
import { resolve } from 'node:path';

/**
 * Renderer runs react-native-web: alias the bare `react-native` specifier to
 * react-native-web, resolve the platform `.web.*` extensions RN packages use,
 * and inject the __DEV__ global RN code expects.
 */
const extensions = [
  '.web.tsx',
  '.web.ts',
  '.web.jsx',
  '.web.js',
  '.tsx',
  '.ts',
  '.jsx',
  '.js',
  '.json',
];

export default defineConfig({
  main: {
    build: {
      // cpu-features is an optional native addon of ssh2 that install does not
      // compile; ssh2 catches the failed require at runtime.
      rollupOptions: {
        external: ['net-snmp', 'electron', 'cpu-features'],
        input: {
          index: resolve(import.meta.dirname, 'src/main/index.ts'),
          // node-client loads this file from the directory of the main bundle.
          'node-worker': resolve(
            import.meta.dirname,
            '../../packages/smi/src/worker/node-worker.ts',
          ),
        },
        output: {
          entryFileNames: (chunk) =>
            chunk.name === 'node-worker' ? 'node-worker.cjs' : '[name].js',
          // Lazy chunks must stay beside the worker: node-client resolves it from __dirname.
          chunkFileNames: '[name]-[hash].js',
        },
      },
    },
  },
  preload: {},
  renderer: {
    resolve: {
      alias: { 'react-native': 'react-native-web' },
      extensions,
    },
    // The dev server pre-bundles with esbuild, which needs the platform extensions too;
    // without them react-native-svg resolves its native Fabric files.
    optimizeDeps: { esbuildOptions: { resolveExtensions: extensions } },
    define: {
      global: 'globalThis',
      __DEV__: JSON.stringify(process.env.NODE_ENV !== 'production'),
      'process.env.NODE_ENV': JSON.stringify(process.env.NODE_ENV ?? 'development'),
    },
    root: resolve(import.meta.dirname, 'src/renderer'),
    build: {
      rollupOptions: {
        input: resolve(import.meta.dirname, 'src/renderer/index.html'),
        // react-native-web ships "use client" directives that are meaningless
        // when bundled for Electron; silence the resulting rollup noise.
        onwarn(warning, warn) {
          if (warning.code === 'MODULE_LEVEL_DIRECTIVE') return;
          warn(warning);
        },
      },
    },
  },
});
