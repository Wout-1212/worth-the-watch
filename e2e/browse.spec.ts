import { readFileSync } from 'node:fs';
import type { Locator, Page } from '@playwright/test';
import { expect, openPopup, test } from './harness';

/**
 * Point at the badge until its card is open. The card closes on any scroll, so
 * the badge is first brought to the middle of the screen and the page given time
 * to report that scroll. (Saved pages have no styling: badges can end up at the
 * very edge, where pointing at them scrolls again.)
 */
async function openCard(page: Page, badge: Locator): Promise<Locator> {
  const watched = page.locator('.wtw-card-host button[data-status="watched"]');
  await expect(async () => {
    await page.mouse.move(0, 0);
    await badge.evaluate(async (element) => {
      element.scrollIntoView({ block: 'center', inline: 'center' });
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    });
    await badge.hover();
    await expect(watched).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 10_000 });
  return watched;
}

/**
 * The saved pages have no styling, so tiles have no size of their own. Give every
 * tile a card-sized box, like on the real sites.
 */
const TILE_CSS = `<style>
  a[data-uia="standard-card"], article[data-testid="card"], a[data-testid="set-item"] {
    display: inline-block; position: relative; overflow: hidden; vertical-align: top;
    width: 240px; height: 135px; margin: 8px;
  }
</style>`;

/**
 * Click with the mouse, where the button is. `click()` retries a moving target
 * (the card fades in) by scrolling the page, which closes the card; a person's
 * click never scrolls.
 */
async function clickInCard(page: Page, button: Locator): Promise<void> {
  await button.evaluate((element) => {
    const root = element.getRootNode() as ShadowRoot;
    return Promise.all(root.getAnimations().map((animation) => animation.finished));
  });
  const box = (await button.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

/** The three browse pages, from the same saved pages the adapter tests use. */
const SITES = [
  {
    name: 'Netflix',
    url: 'www.netflix.com/browse',
    fixture: 'netflix/browse.html',
    tile: 'a[aria-label="Friends"]',
    rating: '7.1',
  },
  {
    name: 'Prime Video',
    url: 'www.primevideo.com/',
    fixture: 'prime/home-page.html',
    tile: 'article[data-card-title^="Gangs of London"]',
    rating: '7.3',
  },
  {
    name: 'Disney+',
    url: 'www.disneyplus.com/nl-nl/home',
    fixture: 'disney/home-page.html',
    tile: 'a[data-testid="set-item"][aria-label^="Happy Feet"]',
    rating: '7.4',
  },
];

for (const { name, url, fixture, tile, rating } of SITES) {
  test(`${name}: badge, hover card and a status that survives a reload`, async ({
    context,
    extensionId,
    site,
    setUp,
  }) => {
    site.set(url, { html: readFileSync(`tests/fixtures/${fixture}`, 'utf8') + TILE_CSS });
    await setUp();

    const page = await context.newPage();
    await page.goto(`https://${url}`);
    const first = page.locator(tile).first();
    await first.scrollIntoViewIfNeeded();
    // Prime draws the badge inside the tile; wherever it is, it shows the rating.
    const badge = page.locator('.wtw-badge-host').filter({ hasText: rating }).first();
    await expect(badge).toBeVisible();

    const watched = await openCard(page, badge);
    await clickInCard(page, watched);
    await expect(watched).toHaveAttribute('aria-pressed', 'true');

    const popup = await openPopup(context, extensionId);
    await expect(popup.getByText('1 watched · 0 watching')).toBeVisible();

    await page.reload();
    await page.locator(tile).first().scrollIntoViewIfNeeded();
    await openCard(page, badge);
    await expect(watched).toHaveAttribute('aria-pressed', 'true');
  });
}
