import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// Builds the browser bundle (react-native-web) served by the LAN server.
const extensions = ['.web.tsx', '.web.ts', '.web.js', '.tsx', '.ts', '.jsx', '.js', '.json'];

export default defineConfig({
  // The dev server pre-bundles with esbuild, which needs the platform extensions too;
  // without them react-native-svg resolves its native Fabric files.
  optimizeDeps: { esbuildOptions: { resolveExtensions: extensions } },
  worker: { format: 'es' },
  root: resolve(import.meta.dirname, 'src/web'),
  resolve: {
    alias: { 'react-native': 'react-native-web' },
    extensions,
  },
  define: {
    global: 'globalThis',
    __DEV__: 'false',
    'process.env.NODE_ENV': '"production"',
  },
  build: {
    outDir: resolve(import.meta.dirname, 'dist/web'),
    emptyOutDir: true,
    rollupOptions: {
      input: resolve(import.meta.dirname, 'src/web/index.html'),
      onwarn(warning, warn) {
        if (warning.code === 'MODULE_LEVEL_DIRECTIVE') return; // react-native-web "use client"
        warn(warning);
      },
    },
  },
});
