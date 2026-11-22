import { defineConfig } from 'vitest/config';
import { WxtVitest } from 'wxt/testing/vitest-plugin';

// WxtVitest adds WXT's aliases (@/, #i18n) and replaces the browser.* APIs
// with an in-memory fake (fakeBrowser), so storage etc. work in tests.
export default defineConfig({
  plugins: [WxtVitest()],
  test: {
    environment: 'happy-dom',
    include: ['tests/**/*.test.ts'],
  },
});
