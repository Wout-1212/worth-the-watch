import { expect, openPopup, test } from './harness';

/**
 * Watch-history imports, on fake pages that behave as awkwardly as the real
 * ones. All titles and dates are made up.
 */

const row = (id: string, date: string, text: string) =>
  `<li data-uia="viewing-activity-page+list-item"><span>${date}</span><a data-uia="viewing-activity-page+list-item+description+title-link" href="/title/${id}">${text}</a></li>`;

/**
 * One array per "page" of history. As on the real page, every episode links to
 * its own id; only a film's id is the one Wikidata knows.
 */
const NETFLIX_PAGES = [
  [
    row('101', '5/12/26', 'Long Show: Seizoen 2: "B2"'),
    row('102', '4/12/26', 'Long Show: Seizoen 2: "B1"'),
    row('2', '3/12/26', 'Some Film'),
  ],
  // Season 1 without a season number, as Netflix often writes it.
  [row('103', '2/11/25', 'Long Show: "A2"'), row('104', '1/11/25', 'Long Show: "A1"')],
  [
    row('105', '2/10/24', 'Friends: "Pilot"'),
    row('3', '1/10/24', 'Old Film'),
    row('106', '1/9/24', 'Gangs of London: "Episode 1"'),
  ],
  [
    // A Dutch title: only the Netflix id (here Happy Feet's) can match it.
    row('70043941', '3/8/24', 'Dansende voetjes'),
    // A show IMDb doesn't have: skipped, and counted once.
    row('107', '2/8/24', 'Onbekende Reeks: Seizoen 1: "Een"'),
    row('108', '1/8/24', 'Onbekende Reeks: Seizoen 2: "Twee"'),
  ],
];

/**
 * The list is drawn well after the page has loaded, and "Show more" is
 * disabled while it fetches, for longer than the importer waits between clicks.
 */
const NETFLIX_HISTORY = `<!doctype html><body><main></main><script>
  const pages = ${JSON.stringify(NETFLIX_PAGES)};
  setTimeout(() => {
    document.querySelector('main').innerHTML =
      '<ul></ul><button data-uia="viewing-activity-page+show-more-btn">Meer weergeven</button>';
    const list = document.querySelector('ul');
    const button = document.querySelector('button');
    const next = () => {
      list.insertAdjacentHTML('beforeend', pages.shift().join(''));
      button.disabled = false;
      if (!pages.length) button.remove();
    };
    button.addEventListener('click', () => {
      button.disabled = true;
      setTimeout(next, 900);
    });
    next();
  }, 1500);
</script></body>`;

test('Netflix: old history address, slow list, load all, import', async ({
  context,
  extensionId,
  site,
  setUp,
}) => {
  site.set('www.netflix.com/viewingactivity', {
    redirect: 'https://www.netflix.com/settings/viewed',
  });
  site.set('www.netflix.com/settings/viewed', { html: NETFLIX_HISTORY });
  await setUp();

  const page = await context.newPage();
  await page.goto('https://www.netflix.com/viewingactivity');
  const panel = page.locator('.wtw-panel-host');
  await panel.getByRole('button', { name: 'Load full history' }).click();
  await expect(page.locator('li')).toHaveCount(11);

  await panel.getByRole('button', { name: 'Check matches' }).click();
  await expect(panel.getByText('4 to import')).toBeVisible();
  // Ended and seen completely (both seasons): ticked as finished for you.
  await expect(panel.locator('input[data-finished="tt9000001"]')).toBeChecked();
  // One episode played: left out unless you tick it. Friends (one episode too) as well.
  await expect(panel.getByRole('checkbox', { name: /Gangs of London/ })).not.toBeChecked();
  await expect(panel.getByRole('checkbox', { name: /Friends/ })).not.toBeChecked();
  await panel.getByRole('checkbox', { name: /Friends/ }).check();
  await expect(panel.getByRole('checkbox', { name: /Happy Feet/ })).toBeChecked();
  await expect(panel.getByText('0 not sure and 1 not found')).toBeVisible();
  // A film you only tried.
  await panel.getByRole('checkbox', { name: /Old Film/ }).uncheck();

  await panel.getByRole('button', { name: 'Import 4' }).click();
  await expect(panel.getByText('4 statuses added or updated.')).toBeVisible();
  const popup = await openPopup(context, extensionId);
  await expect(popup.getByText('3 watched · 1 watching')).toBeVisible();

  // The next import remembers the film you left out.
  await page.reload();
  await panel.getByRole('button', { name: 'Load full history' }).click();
  await expect(page.locator('li')).toHaveCount(11);
  await panel.getByRole('button', { name: 'Check matches' }).click();
  await expect(panel.getByRole('checkbox', { name: /Old Film/ })).not.toBeChecked();
});

/** The same kind of history as Netflix's "Download all" file: no ids, no quotes. */
const NETFLIX_CSV = [
  'Title,Date',
  '"Long Show: Seizoen 2: B2","12/5/26"',
  '"Long Show: Seizoen 2: B1","12/4/26"',
  '"Long Show: A2","11/2/25"',
  '"Long Show: A1","11/1/25"',
  '"Some Film","12/3/26"',
].join('\r\n');

test('Netflix: import from the downloaded history file', async ({
  context,
  extensionId,
  site,
  setUp,
}) => {
  site.set('www.netflix.com/settings/viewed', { html: NETFLIX_HISTORY });
  await setUp();

  const page = await context.newPage();
  await page.goto('https://www.netflix.com/settings/viewed');
  const panel = page.locator('.wtw-panel-host');
  const chooser = page.waitForEvent('filechooser');
  await panel.getByRole('button', { name: 'Choose the file' }).click();
  await (
    await chooser
  ).setFiles({
    name: 'NetflixViewingHistory.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(NETFLIX_CSV),
  });

  await expect(panel.locator('input[data-finished="tt9000001"]')).toBeChecked();
  await panel.getByRole('button', { name: 'Import 2' }).click();
  const popup = await openPopup(context, extensionId);
  await expect(popup.getByText('2 watched · 0 watching')).toBeVisible();
});

test('Netflix: no history panel in ratings-only mode', async ({ context, site, setUp }) => {
  site.set('www.netflix.com/settings/viewed', { html: NETFLIX_HISTORY });
  await setUp('Ratings only');

  const page = await context.newPage();
  await page.goto('https://www.netflix.com/settings/viewed');
  await expect(page.locator('li').first()).toBeVisible();
  await expect(page.locator('.wtw-panel-host')).toHaveCount(0);
});

/** Synthetic, in the shape tests/prime-history.test.ts describes. */
const PRIME_DATA = {
  widgets: [
    {
      widgetType: 'watch-history',
      content: {
        content: {
          titles: [
            {
              date: 'November 20, 2026',
              titles: [
                {
                  title: { text: 'Some Film', href: '/detail/0AAAAAAAAAAAAA/ref=atv_wh' },
                  gti: 'amzn1.dv.gti.aaa',
                  time: Date.UTC(2026, 10, 20),
                },
              ],
            },
          ],
        },
      },
    },
  ],
};

test('Prime Video: history from the page is imported', async ({
  context,
  extensionId,
  site,
  setUp,
}) => {
  site.set('www.primevideo.com/settings/watch-history', {
    html: `<!doctype html><body><script type="text/template">${JSON.stringify({ props: PRIME_DATA })}</script></body>`,
  });
  await setUp();

  const page = await context.newPage();
  await page.goto('https://www.primevideo.com/settings/watch-history');
  const panel = page.locator('.wtw-panel-host');
  await panel.getByRole('button', { name: 'Check matches' }).click();
  await panel.getByRole('button', { name: 'Import 1' }).click();
  const popup = await openPopup(context, extensionId);
  await expect(popup.getByText('1 watched · 0 watching')).toBeVisible();
});
