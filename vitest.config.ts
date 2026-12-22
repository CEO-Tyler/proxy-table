import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['packages/*/src/**/*.test.ts'],
    environment: 'node',
    setupFiles: ['./vitest.setup.ts'],
    // The whole-game tests of packages/rules take a few seconds each; on a busy or slower machine
    // the 5 s default failed them though nothing was wrong.
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
