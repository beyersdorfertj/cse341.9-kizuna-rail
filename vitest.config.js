import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    env: { SESSION_SECRET: 'test-secret' },
    globalSetup: ['./tests/global-setup.js'],
    setupFiles: ['./tests/setup.js'],
    fileParallelism: false,
    hookTimeout: 120_000
  }
});
