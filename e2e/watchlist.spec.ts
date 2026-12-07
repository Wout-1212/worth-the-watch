import { readFileSync } from 'node:fs';
import { expect, openPopup, test } from './harness';
import { clickInCard, openCard, TILE_CSS } from './card';

test('Netflix: add to the watchlist, see it on the watchlist page, import an IMDb file', async ({
  context,
  extensionId,
  site,
  setUp,
}) => {
  const html = readFileSync('tests/fixtures/netflix/browse.html', 'utf8') + TILE_CSS;
  site.set('www.netflix.com/browse', { html });
  await setUp();

  const page = await context.newPage();
  await page.goto('https://www.netflix.com/browse');
  await page.locator('a[aria-label="Friends"]').first().scrollIntoViewIfNeeded();
  const badge = page.locator('.wtw-badge-host').filter({ hasText: '7.1' }).first();
  await expect(badge).toBeVisible();

  await openCard(page, badge);
  const toggle = page.locator('.wtw-card-host button[data-action="watchlist"]');
  await clickInCard(page, toggle);
  await expect(toggle).toHaveText('✓ On your watchlist');
  await expect(badge.locator('.listed')).toBeVisible();
  await page.reload();
  await expect(badge.locator('.listed')).toBeVisible();

  const list = await context.newPage();
  await list.goto(`chrome-extension://${extensionId}/watchlist.html`);
  const friends = list.getByRole('listitem').filter({ hasText: 'Friends' });
  await expect(friends).toContainText('7.1');
  await expect(friends.getByRole('link', { name: 'Open on Netflix' })).toHaveAttribute(
    'href',
    /^https:\/\/www\.netflix\.com\/title\/\d+$/,
  );
  const popup = await openPopup(context, extensionId);
  await expect(popup.getByRole('button', { name: 'Watchlist (1)' })).toBeVisible();

  // Friends has ended: watched, so gone from the list and the badge, but still there when asked for.
  await openCard(page, badge);
  await clickInCard(page, page.locator('.wtw-card-host button[data-status="watched"]'));
  await expect(badge.locator('.listed')).toBeHidden();
  await expect(friends).toBeHidden();
  await list.getByRole('checkbox', { name: 'Show finished and not interested' }).check();
  await expect(friends).toContainText('Watched');

  const chooser = list.waitForEvent('filechooser');
  await list.getByRole('button', { name: 'Choose the file' }).click();
  await (
    await chooser
  ).setFiles({
    name: 'watchlist.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('Const,Title,Title Type,Year\ntt9999999,"Not, in the data",Movie,2030\n'),
  });
  await expect(list.getByRole('status')).toContainText('1 added · 0 already on your list.');
  const imported = list.getByRole('listitem').filter({ hasText: 'Not, in the data' });
  await expect(imported).toContainText('No rating');
  await list.getByRole('button', { name: 'Undo this import' }).click();
  await expect(imported).toBeHidden();
  await expect(friends).toBeVisible();
});

test('Netflix: marking a title Watching puts it on the watchlist', async ({
  context,
  extensionId,
  site,
  setUp,
}) => {
  const html = readFileSync('tests/fixtures/netflix/browse.html', 'utf8') + TILE_CSS;
  site.set('www.netflix.com/browse', { html });
  await setUp();

  const page = await context.newPage();
  await page.goto('https://www.netflix.com/browse');
  await page.locator('a[aria-label="Friends"]').first().scrollIntoViewIfNeeded();
  const badge = page.locator('.wtw-badge-host').filter({ hasText: '7.1' }).first();
  await expect(badge).toBeVisible();
  const watching = page.locator('.wtw-card-host button[data-status="watching"]');
  await openCard(page, badge);
  await clickInCard(page, watching);
  await expect(badge.locator('.listed')).toBeVisible();

  const list = await context.newPage();
  await list.goto(`chrome-extension://${extensionId}/watchlist.html`);
  const friends = list.getByRole('listitem').filter({ hasText: 'Friends' });
  await expect(friends).toContainText('Watching');
  await expect(friends.getByRole('link', { name: 'Open on Netflix' })).toBeVisible();

  // Removing it sticks; it stays Watching.
  await friends.getByRole('button', { name: 'Remove' }).click();
  await expect(friends).toBeHidden();
  await expect(badge.locator('.listed')).toBeHidden();
  await page.reload();
  await expect(badge.locator('.status.watching')).toBeVisible();
  await expect(badge.locator('.listed')).toBeHidden();
});

test('Netflix: caught up with a series, and the date of its next season', async ({
  context,
  extensionId,
  site,
  setUp,
}) => {
  const html = readFileSync('tests/fixtures/netflix/browse.html', 'utf8') + TILE_CSS;
  site.set('www.netflix.com/browse', { html });
  site.set('api.tvmaze.com/schedule/full', {
    json: [
      {
        season: 3,
        number: 1,
        airdate: '2099-01-05',
        _embedded: { show: { externals: { imdb: 'tt7587890' } } },
      },
    ],
  });
  await setUp();

  const page = await context.newPage();
  await page.goto('https://www.netflix.com/browse');
  const badge = page.locator('.wtw-badge-host').filter({ hasText: '7.2' }).first();
  await expect(badge).toBeAttached();
  await openCard(page, badge);
  await clickInCard(page, page.locator('.wtw-card-host button[data-action="watchlist"]'));
  await expect(badge.locator('.listed')).toBeVisible();

  const list = await context.newPage();
  await list.goto(`chrome-extension://${extensionId}/watchlist.html`);
  const rookie = list.locator('ul.all li').filter({ hasText: 'The Rookie' });
  await rookie.getByRole('button', { name: "I'm caught up" }).click();
  await expect(rookie).toContainText('Caught up');

  const dates = list.getByRole('checkbox', { name: 'Show release dates' });
  await dates.check();
  await expect(rookie).toContainText('Season 3 on 5 January 2099');
  await expect(list.getByRole('heading', { name: 'New and coming' })).toBeVisible();
  await dates.uncheck();
  await expect(rookie).not.toContainText('2099');

  await rookie.getByRole('button', { name: 'Not caught up' }).click();
  await expect(rookie).toContainText('Watching');

  // Marked Watched without being on the list: a running series joins it, not dimmed.
  await rookie.getByRole('button', { name: 'Remove' }).click();
  await openCard(page, badge);
  await clickInCard(page, page.locator('.wtw-card-host button[data-status="watched"]'));
  await expect(rookie).toContainText('Caught up');
  await expect(badge.locator('.listed')).toBeVisible();
  await expect(page.locator('.wtw-dim')).toHaveCount(0);
});
