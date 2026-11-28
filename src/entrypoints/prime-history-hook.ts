import { defineUnlistedScript } from 'wxt/utils/define-unlisted-script';
import { HOOK_MESSAGE, parseHistoryJson } from '@/content/adapters/prime-history';

/**
 * Runs IN the Prime Video page (not in the extension's isolated content-script
 * world), only on the watch-history page, injected by the content script.
 *
 * Why: older history loads while you scroll, through the page's own fetch()
 * calls, and a content script can't see those. This wraps window.fetch,
 * looks at JSON responses only, and passes on the watch-history entries it
 * finds as a window message. It never changes a request or a response, and
 * sends nothing anywhere else.
 */
export default defineUnlistedScript(() => {
  const w = window as Window & { __wtwHistoryHook?: boolean };
  if (w.__wtwHistoryHook) return; // injected twice (SPA navigation)
  w.__wtwHistoryHook = true;

  const original = window.fetch;
  window.fetch = async function (this: unknown, ...args: Parameters<typeof fetch>) {
    const response = await original.apply(this, args);
    if (response.headers.get('content-type')?.includes('application/json')) {
      response
        .clone()
        .json()
        .then((json: unknown) => {
          const entries = parseHistoryJson(json);
          if (entries.length) {
            window.postMessage({ source: HOOK_MESSAGE, entries }, window.location.origin);
          }
        })
        .catch(() => {
          // Not parsable: not ours to worry about.
        });
    }
    return response;
  };
});
