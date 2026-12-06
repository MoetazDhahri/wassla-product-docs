import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

const require = createRequire(import.meta.url);
// Resolved from this app so shared packages (which do not depend on react-native-web) can be aliased too.
const reactNativeWeb = join(
  dirname(require.resolve('react-native-web/package.json')),
  'dist',
  'index.js',
);
const vectorIconsMock = resolve(process.cwd(), 'test/mocks/expo-vector-icons.tsx');

export default defineConfig({
  resolve: {
    // Components are written for React Native and render in tests through react-native-web.
    alias: [
      { find: /^react-native$/, replacement: reactNativeWeb },
      { find: '@expo/vector-icons', replacement: vectorIconsMock },
    ],
    dedupe: ['react', 'react-dom'],
  },
  oxc: { jsx: { runtime: 'automatic' } },
  test: {
    environment: 'jsdom',
    include: ['test/**/*.test.{ts,tsx}'],
    setupFiles: ['test/setup.ts'],
    css: false,
    // Keep the per-test budget above the async wait so the useful error wins.
    testTimeout: 30_000,
    fileParallelism: false,
  },
});
