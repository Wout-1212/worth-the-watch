import { defineConfig } from 'wxt';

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

  manifest: {
    name: '__MSG_extName__',
    description: '__MSG_extDescription__',
    default_locale: 'en',
    // Minimal permissions (docs/PROJECT.md §4). Content-script matches give
    // access to the streaming sites; more permissions are added only when a
    // feature needs them.
    permissions: [
      'storage',
      // Hidden page that runs the dataset-build worker.
      'offscreen',
      // The IMDb dataset (~100 MB in IndexedDB) may exceed the default quota.
      'unlimitedStorage',
      // The weekly automatic IMDb data update (no install warning).
      'alarms',
    ],
    // The only host contacted: IMDb's dataset files. Required, because the
    // host sends no CORS headers (docs/PROJECT.md §7.4).
    host_permissions: ['https://datasets.imdbws.com/*'],
    // The watch-history hook runs inside the Prime page, so the page must be
    // allowed to load it (src/entrypoints/prime-history-hook.ts).
    web_accessible_resources: [
      {
        resources: ['prime-history-hook.js'],
        matches: ['https://www.primevideo.com/*'],
      },
    ],
    action: {
      default_title: '__MSG_extName__',
    },
  },
});
