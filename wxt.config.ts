import { defineConfig } from 'wxt';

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
  // unpacked in Opera GX (or Chrome) once; WXT reloads it on changes.
  webExt: {
    disabled: true,
  },

  manifest: {
    name: '__MSG_extName__',
    description: '__MSG_extDescription__',
    default_locale: 'en',
    // Minimal permissions (docs/PROJECT.md §4). Content-script matches give
    // access to the streaming sites; more permissions are added only when a
    // feature needs them (e.g. the IMDb dataset host for the download).
    permissions: ['storage'],
    action: {
      default_title: '__MSG_extName__',
    },
  },
});
