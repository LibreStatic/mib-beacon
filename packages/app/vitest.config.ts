import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Mounted tests render the real components through react-native-web, as the web app does.
  resolve: {
    alias: {
      'react-native': 'react-native-web',
      // Node would load the native build of the icon renderer; the web app gets this one.
      'react-native-svg': 'react-native-svg/lib/module/ReactNativeSVG.web.js',
    },
    extensions: ['.web.tsx', '.web.ts', '.web.js', '.tsx', '.ts', '.mjs', '.js', '.json'],
  },
  esbuild: { jsx: 'automatic' },
  test: {
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
    server: { deps: { inline: [/react-native/] } },
    // Large streaming-import fixtures can exceed Vitest's 5s default while
    // the workspace projects are competing for CPU.
    testTimeout: 10_000,
  },
});
