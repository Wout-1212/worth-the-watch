import { defineConfig } from 'wxt';
import { manifestFor } from './manifest.config';

/**
 * When this build (or `pnpm dev` session) started, shown in the console, popup
 * and dashboard, so it's easy to see whether the browser runs the newest code.
 */
const BUILD_STAMP = new Date().toLocaleString('en-GB', {
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

// WXT config: https://wxt.dev/api/config.html
// Everything in src/entrypoints/ becomes part of the generated manifest.json
// (see .output/chrome-mv3/manifest.json after a build).
export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-vue', '@wxt-dev/i18n/module'],

  // No auto-imports: every file imports what it uses, so it's always clear
  // where a function comes from.
  imports: false,

  // Don't auto-launch a browser in dev mode. Load .output/chrome-mv3-dev
  // unpacked in Opera GX (or Chrome); WXT rebuilds on save, but reload the
  // extension (and open a new tab) to be sure content scripts are current.
  webExt: {
    disabled: true,
  },

  vite: () => ({
    define: { __WTW_BUILD__: JSON.stringify(BUILD_STAMP) },
  }),

  // Our part of manifest.json (permissions, the production key, …): manifest.config.ts.
  manifest: (env) => manifestFor(env),
});
