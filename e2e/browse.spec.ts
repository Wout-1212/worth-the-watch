import { readFileSync } from 'node:fs';
import { expect, openPopup, test } from './harness';
import { clickInCard, openCard, TILE_CSS } from './card';

/** The three browse pages, from the same saved pages the adapter tests use. */
const SITES = [
  {
    name: 'Netflix',
    url: 'www.netflix.com/browse',
    fixture: 'netflix/browse.html',
    tile: 'a[aria-label="Friends"]',
    rating: '7.1',
    titlePage: 'https://www.netflix.com/',
  },
  {
    name: 'Prime Video',
    url: 'www.primevideo.com/',
    fixture: 'prime/home-page.html',
    tile: 'article[data-card-title^="Gangs of London"]',
    rating: '7.3',
    titlePage: 'https://www.primevideo.com/',
  },
  {
    name: 'Disney+',
    url: 'www.disneyplus.com/nl-nl/home',
    fixture: 'disney/home-page.html',
    tile: 'a[data-testid="set-item"][aria-label^="Happy Feet"]',
    rating: '7.4',
    titlePage: 'https://www.disneyplus.com/',
  },
];

for (const { name, url, fixture, tile, rating, titlePage } of SITES) {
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
    // The watchlist links back to the title's page on this service.
    await clickInCard(page, page.locator('.wtw-card-host button[data-action="watchlist"]'));
    const list = await context.newPage();
    await list.goto(`chrome-extension://${extensionId}/watchlist.html`);
    const link = list.getByRole('link', { name: `Open on ${name}` });
    await expect(link).toHaveAttribute('href', new RegExp(`^${titlePage}.*(title|detail|entity)`));
    await list.close();

    await openCard(page, badge);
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
