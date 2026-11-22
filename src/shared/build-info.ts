import { browser } from 'wxt/browser';

/** Replaced at build time by wxt.config.ts (`define`); absent in tests. */
declare const __WTW_BUILD__: string;

/**
 * "v0.1.0 · built 22-11 21:47": shown in the console, popup and dashboard, so
 * it's obvious whether the browser runs the newest build.
 */
export function buildLabel(): string {
  const built = typeof __WTW_BUILD__ === 'string' ? __WTW_BUILD__ : 'unknown';
  const version = browser.runtime.getManifest().version;
  return `v${version} · built ${built}`;
}
