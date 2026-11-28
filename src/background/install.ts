import { browser } from 'wxt/browser';

export const WELCOME_PAGE = '/welcome.html';

/**
 * First install: open the welcome page (choose a mode, download the IMDb
 * data). Updates open nothing. Installing from a store, the store page can
 * take the focus back after its "added" bubble; the welcome tab is brought
 * forward once more a moment later (seen by Lwolf12/show-imdb-ratings).
 */
export async function onInstall(reason: string, refocusAfterMs = 2000): Promise<void> {
  if (reason !== 'install') return;
  const tab = await browser.tabs.create({ url: browser.runtime.getURL(WELCOME_PAGE) });
  if (tab?.id === undefined) return;
  setTimeout(() => {
    browser.tabs.update(tab.id!, { active: true }).catch(() => {
      // Closed already: fine.
    });
  }, refocusAfterMs);
}
