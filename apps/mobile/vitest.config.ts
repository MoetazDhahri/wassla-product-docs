import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { defineConfig } from 'vitest/config';

const require = createRequire(import.meta.url);
// Resolved from this app so shared packages (which do not depend on react-native-web) can be aliased too.
const reactNativeWeb = join(
  dirname(require.resolve('react-native-web/package.json')),
  'dist',
  'index.js',
);

export default defineConfig({
  resolve: {
    // Components are written for React Native and render in tests through react-native-web.
    alias: [{ find: /^react-native$/, replacement: reactNativeWeb }],
    dedupe: ['react', 'react-dom'],
  },
  oxc: { jsx: { runtime: 'automatic' } },
  test: {
    environment: 'jsdom',
    include: ['test/**/*.test.{ts,tsx}'],
    setupFiles: ['test/setup.ts'],
    css: false,
    // Inside a test, a screen waits on several mocked round-trips. Vitest's
    // 5 s default is the same budget as the 5 s async wait, so under CI load
    // the test can time out before the wait reports which element is missing.
    // Keep the per-test budget above the wait so the useful error wins.
    testTimeout: 15_000,
  },
});
