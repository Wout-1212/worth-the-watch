import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { parsePrimeTitle, primeAdapter } from '@/content/adapters/prime';
import type { TileInfo } from '@/content/adapters/types';

describe('primeAdapter.matches', () => {
  it('handles primevideo.com pages', () => {
    expect(primeAdapter.matches(new URL('https://www.primevideo.com/storefront/home'))).toBe(true);
  });

  it('ignores other sites', () => {
    expect(primeAdapter.matches(new URL('https://www.netflix.com/browse'))).toBe(false);
    expect(primeAdapter.matches(new URL('https://www.primevideo.com.evil.example/'))).toBe(false);
  });
});

describe('parsePrimeTitle', () => {
  it.each([
    // Season suffixes in the forms seen on the site
    ['Reacher - Season 4', { title: 'Reacher', season: 4 }],
    ['Suits Season 1', { title: 'Suits', season: 1 }],
    ['De IRT Affaire - Seizoen 1', { title: 'De IRT Affaire', season: 1 }],
    ['Seks, Zweet en Tranen S1', { title: 'Seks, Zweet en Tranen', season: 1 }],
    ['Person of Interest: The Complete First Season', { title: 'Person of Interest', season: 1 }],
    ['The Originals: The Complete 3rd Season', { title: 'The Originals', season: 3 }],
    ['Good Omens  - Season 1', { title: 'Good Omens', season: 1 }],
    [
      'The Lord of the Rings: The Rings of Power - Season 3',
      { title: 'The Lord of the Rings: The Rings of Power', season: 3 },
    ],
    // Tags that aren't part of the title
    ['The Office [US] - Season 1', { title: 'The Office', season: 1 }],
    ['Interstellar (4K UHD)', { title: 'Interstellar' }],
    ['Borat (2006)', { title: 'Borat', year: 2006 }],
    // Found by scanning every tile of the saved home page
    ['The O.C. The Complete First Season', { title: 'The O.C.', season: 1 }],
    ['Top Gear: Series 21', { title: 'Top Gear', season: 21 }],
    ['Blippi Field Trips S01', { title: 'Blippi Field Trips', season: 1 }],
    ['Bosch Season 1 (4K UHD)', { title: 'Bosch', season: 1 }],
    ['Sneaky Pete - Season 1 (4K UHD)', { title: 'Sneaky Pete', season: 1 }],
    ["Magnum P.I. ('18), Season 3", { title: 'Magnum P.I.', season: 3, year: 2018 }],
    ['The Stinky & Dirty Show - Season 2 Part 1', { title: 'The Stinky & Dirty Show', season: 2 }],
    [
      'Harry Potter and the Deathly Hallows - Part 1',
      { title: 'Harry Potter and the Deathly Hallows - Part 1' },
    ],
  ])('%s', (raw, expected) => {
    expect(parsePrimeTitle(raw)).toEqual({ altTitles: [], ...expected });
  });

  it('keeps a bracketed original title as an alternative', () => {
    expect(parsePrimeTitle('Altijd Kerst (Forever Christmas)')).toEqual({
      title: 'Altijd Kerst',
      altTitles: ['Forever Christmas'],
    });
  });

  it('strips a channel prefix but keeps the full form as an alternative', () => {
    expect(parsePrimeTitle('VRT - Onder De Radar - Season 1')).toEqual({
      title: 'Onder De Radar',
      altTitles: ['VRT - Onder De Radar'],
      season: 1,
    });
  });

  it.each([
    'Apollo 13',
    'Blade Runner 2049',
    'Open Season',
    "Ocean's Eleven",
    '(500) Days of Summer',
  ])('leaves real titles alone: %s', (raw) => {
    expect(parsePrimeTitle(raw)).toEqual({ title: raw, altTitles: [] });
  });
});

describe('primeAdapter.findTiles on the saved home page', () => {
  let page: Document;
  let tiles: TileInfo[];
  const byRaw = (raw: string) => tiles.find((t) => t.rawTitle === raw);

  beforeAll(() => {
    const html = readFileSync('tests/fixtures/prime/home-page.html', 'utf8');
    page = new DOMParser().parseFromString(html, 'text/html');
    tiles = primeAdapter.findTiles(page);
  });

  it('finds the film and series tiles, and skips sports', () => {
    expect(tiles.length).toBeGreaterThan(200);
    expect(tiles.every((t) => t.type === 'movie' || t.type === 'series')).toBe(true);
    const all = page.querySelectorAll('article[data-testid="card"]').length;
    expect(tiles.length).toBeLessThan(all); // EVENT / League tiles are skipped
  });

  it('reads Prime’s own id from the detail link on (almost) every tile', () => {
    const withId = tiles.filter((t) => t.serviceId);
    expect(withId.length / tiles.length).toBeGreaterThan(0.95);
    for (const t of withId) expect(t.serviceId).toMatch(/^[A-Z0-9]{10,}$/);
  });

  it('parses a series tile', () => {
    expect(byRaw('Reacher - Season 4')).toMatchObject({
      title: 'Reacher',
      season: 4,
      type: 'series',
    });
  });

  it('parses a movie tile', () => {
    expect(byRaw('Interstellar')).toMatchObject({ title: 'Interstellar', type: 'movie' });
  });

  it('reads the progress bar of a "Continue watching" tile', () => {
    const tile = byRaw('Example Show - Season 1');
    expect(tile?.progress).toBeCloseTo(0.18, 1);
  });

  it('puts the badge on the artwork', () => {
    const tile = byRaw('Interstellar')!;
    expect(primeAdapter.badgeAnchor!(tile).getAttribute('data-testid')).toBe('packshot');
    // The hover card goes where Prime's enlarged preview lives.
    const mount = primeAdapter.cardMount!(tile)!;
    expect(mount.getAttribute('data-testid')).toBe('card-section');
    expect(mount.contains(primeAdapter.badgeAnchor!(tile))).toBe(true);
  });

  it('takes release years from the page data for the rows present at load', () => {
    const withYear = tiles.filter((t) => t.year);
    expect(withYear.length).toBeGreaterThan(40);
    for (const t of withYear) expect(t.year).toBeGreaterThan(1900);
    // A season tile carries the season's year, not the show's start year.
    expect(byRaw('Mascarade - Season 1')?.year).toBe(2026);
  });
});

describe.each([
  // [page, minimum tiles]: detail pages only have their "related" rows
  ['category-page', 50],
  ['search-results-page', 50],
  ['detail-movie-page', 5],
  ['detail-series-page', 5],
])('primeAdapter.findTiles on a saved %s', (page, minTiles) => {
  let tiles: TileInfo[];

  beforeAll(() => {
    const html = readFileSync(`tests/fixtures/prime/${page}.html`, 'utf8');
    tiles = primeAdapter.findTiles(new DOMParser().parseFromString(html, 'text/html'));
  });

  it('finds the same kind of tiles, with ids', () => {
    expect(tiles.length).toBeGreaterThan(minTiles);
    expect(tiles.filter((t) => t.serviceId).length / tiles.length).toBeGreaterThan(0.95);
  });

  it('leaves no season suffix in any parsed title', () => {
    for (const t of tiles) expect(t.title).not.toMatch(/\b(season|seizoen|series) \d+$/i);
  });
});

describe('page data without the expected shape', () => {
  it('still finds tiles, just without years', () => {
    const html = `<article data-testid="card" data-card-title="Interstellar" data-card-entity-type="Movie">
      <a href="/detail/0ABCDEFGHIJKLMNOPQRSTUVWXY/"></a></article>
      <script id="dv-web-page-hydration-data" type="application/json">{not json</script>`;
    const tiles = primeAdapter.findTiles(new DOMParser().parseFromString(html, 'text/html'));
    expect(tiles).toHaveLength(1);
    expect(tiles[0]!.year).toBeUndefined();
  });

  it('ignores placeholder years (Prime said 1905 for a 2018 series)', () => {
    const html = `<article data-testid="card" data-card-title="Tom Clancy's Jack Ryan - Season 1" data-card-entity-type="TV Show">
      <a href="/detail/0ONGKHWBI6Y2CABWUR56DP08PM/"></a></article>
      <script id="dv-web-page-hydration-data" type="application/json">
        {"items":[{"link":{"url":"/detail/0ONGKHWBI6Y2CABWUR56DP08PM"},"releaseYear":"1905"}]}
      </script>`;
    const [tile] = primeAdapter.findTiles(new DOMParser().parseFromString(html, 'text/html'));
    expect(tile!.year).toBeUndefined();
  });
});

describe('primeAdapter.readDetail (detail pages)', () => {
  const load = (name: string) =>
    new DOMParser().parseFromString(
      readFileSync(`tests/fixtures/prime/${name}.html`, 'utf8'),
      'text/html',
    );
  const url = new URL('https://www.primevideo.com/detail/0KQ8YSS5T6HD9Z/ref=atv');

  it('reads a series page: title, year, season and the episodes (progress added in the test)', () => {
    const doc = load('detail-series-page');
    // The fixture has no viewing progress (personal): add bars as Prime shows them.
    const values = [100, 91, 40, 0, 0, 0, 0, 0];
    doc.querySelectorAll('[data-testid="episode-list-item"]').forEach((item, i) => {
      const bar = doc.createElement('div');
      bar.setAttribute('data-testid', 'progress-bar');
      bar.setAttribute('aria-valuenow', String(values[i] ?? 0));
      item.querySelector('[data-testid="episode-packshot"]')!.append(bar);
    });
    expect(primeAdapter.readDetail!(doc, url)).toMatchObject({
      serviceId: '0KQ8YSS5T6HD9Z',
      title: 'Reacher',
      type: 'series',
      year: 2026,
      season: 4,
      episodes: values,
    });
  });

  it('reads a film page; no progress when the page shows none', () => {
    const info = primeAdapter.readDetail!(load('detail-movie-page'), url)!;
    expect(info).toMatchObject({ type: 'movie', rawTitle: "Tom Clancy's Jack Ryan: Ghost War" });
    expect(info.progress).toBeUndefined();
  });

  it('is null away from a detail page', () => {
    expect(
      primeAdapter.readDetail!(load('detail-movie-page'), new URL('https://www.primevideo.com/')),
    ).toBeNull();
  });
});
