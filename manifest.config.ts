import { existsSync, readFileSync } from 'node:fs';
import type { UserManifest } from 'wxt';

/**
 * The parts of manifest.json we write ourselves; WXT adds the rest from
 * src/entrypoints/ (content scripts, pages, background).
 * Separate from wxt.config.ts so tests can check it (tests/manifest.test.ts).
 */

/**
 * Fixes the extension id for production builds (see scripts/make-key.mjs):
 * friends who unzip a new version into another folder keep their data.
 * Not in development, so the author's own dev install keeps its id and data.
 */
const PUBLIC_KEY_FILE = 'keys/extension-public-key.txt';

/**
 * Chromium 111: content scripts in the page's own world (Disney+ data,
 * src/entrypoints/disney-data.content.ts). Offscreen documents (the IMDb data
 * build) need 109.
 */
export const MINIMUM_CHROME_VERSION = '111';

export function manifestFor({ mode }: { mode: string }): UserManifest {
  const key =
    mode === 'production' && existsSync(PUBLIC_KEY_FILE)
      ? readFileSync(PUBLIC_KEY_FILE, 'utf8').trim()
      : undefined;
  return {
    name: '__MSG_extName__',
    description: '__MSG_extDescription__',
    default_locale: 'en',
    minimum_chrome_version: MINIMUM_CHROME_VERSION,
    ...(key && { key }),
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
    // IMDb's dataset files. Required, because the host sends no CORS headers
    // (docs/PROJECT.md §7.4). The optional release dates (api.tvmaze.com) need
    // no entry here: TVmaze allows any origin.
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
  };
}
