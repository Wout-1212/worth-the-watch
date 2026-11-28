import { defineContentScript } from 'wxt/utils/define-content-script';
import {
  DATA_MESSAGE,
  EXPLORE_URL,
  parseExplore,
  READY_MESSAGE,
  type DisneyTitle,
} from '@/content/adapters/disney-data';

/**
 * Runs IN the Disney+ page (the "main world"), before the page's own scripts
 * (document_start). Why: Disney+ loads its catalogue with fetch() as soon as
 * the page opens, and only the page's own world sees those calls; a normal
 * content script starts too late and lives in a separate world.
 *
 * It wraps window.fetch, reads only the catalogue responses (explore …/page,
 * …/set, …/search), and passes on id, title, type and year per title as a
 * window message (src/content/adapters/disney-data.ts). It never changes a
 * request or a response and sends nothing anywhere else.
 *
 * The extension's content script starts later (document_idle), so everything
 * seen is kept and sent again when it says it's listening (READY_MESSAGE).
 */
export default defineContentScript({
  matches: ['https://www.disneyplus.com/*'],
  world: 'MAIN',
  runAt: 'document_start',
  main() {
    const seen = new Map<string, DisneyTitle>();
    const origin = window.location.origin;
    const post = (titles: DisneyTitle[]) => {
      if (titles.length) window.postMessage({ source: DATA_MESSAGE, titles }, origin);
    };

    const original = window.fetch;
    window.fetch = async function (this: unknown, ...args: Parameters<typeof fetch>) {
      const response = await original.apply(this, args);
      const url =
        typeof args[0] === 'string' ? args[0] : args[0] instanceof URL ? args[0].href : args[0].url;
      if (EXPLORE_URL.test(url) && response.headers.get('content-type')?.includes('json')) {
        response
          .clone()
          .json()
          .then((json: unknown) => {
            const titles = parseExplore(json);
            for (const t of titles) seen.set(t.id, t);
            post(titles);
          })
          .catch(() => {
            // Not parsable: not ours to worry about.
          });
      }
      return response;
    };

    window.addEventListener('message', (event) => {
      if (
        event.source === window &&
        (event.data as { source?: unknown })?.source === READY_MESSAGE
      ) {
        post([...seen.values()]);
      }
    });
  },
});
