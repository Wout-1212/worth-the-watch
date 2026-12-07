import { defineConfig } from '@playwright/test';

// Browser tests of the built extension (e2e/). `pnpm e2e` builds first.
// Vitest (tests/) checks the pieces; these check that they work together in a
// real browser: injection, timing, messaging and storage.
export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  // A trace of every failure: `pnpm exec playwright show-trace test-results/…/trace.zip`.
  use: { trace: 'retain-on-failure', screenshot: 'only-on-failure' },
});
