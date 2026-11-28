import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createDisneyAdapter } from '@/content/adapters/disney';
import { createDisneyCatalog } from '@/content/adapters/disney-data';

/** Cleaned Disney+ pages (scripts/clean-fixture.mjs): no profile, no Continue watching. */
function page(name: string): Document {
  const html = readFileSync(`tests/fixtures/disney/${name}.html`, 'utf8');
  return new DOMParser().parseFromString(html, 'text/html');
}

const adapter = createDisneyAdapter(createDisneyCatalog());

describe('disneyAdapter.matches', () => {
  it('handles Disney+ only', () => {
    expect(adapter.matches(new URL('https://www.disneyplus.com/nl-nl/home'))).toBe(true);
    expect(adapter.matches(new URL('https://www.primevideo.com/'))).toBe(false);
  });
});

describe('disneyAdapter.findTiles on saved pages (labels only, before Disney+ data)', () => {
  it('finds the cards in every kind of row on the home page', () => {
    const doc = page('home-page');
    const tiles = adapter.findTiles(doc);
    const within = (testid: string) =>
      tiles.filter((t) => t.element.closest(`[data-testid="${testid}"]`)).length;
    expect(tiles.length).toBeGreaterThan(150);
    expect(within('hero-carousel-shelf')).toBeGreaterThan(5); // the big carousel at the top
    expect(within('set-shelf')).toBeGreaterThan(100); // normal rows
    expect(within('hero-inline-set-shelf')).toBeGreaterThan(5);
    for (const t of tiles) {
      expect(t.serviceId).toMatch(/^[0-9a-f-]{36}$/);
      expect(t.title).not.toMatch(/Selecteer|Classificatie|Releasedatum/);
      expect(t.title.length).toBeGreaterThan(0);
    }
  });

  it('reads category, search and suggestion cards', () => {
    expect(adapter.findTiles(page('category-page'))).toHaveLength(50);
    const search = adapter.findTiles(page('search-page'));
    expect(search).toHaveLength(50);
    // Search labels carry the year.
    expect(search.filter((t) => t.year).length).toBeGreaterThan(40);
    expect(adapter.findTiles(page('movie-page'))).toHaveLength(8);
  });

  it('skips the episode list on a series page (no episode ratings)', () => {
    const doc = page('series-page');
    const tiles = adapter.findTiles(doc);
    expect(tiles).toHaveLength(8); // the suggestions
    expect(doc.querySelectorAll('[data-testid="set-item"]').length).toBeGreaterThan(8);
  });

  it('cleans branding and credits out of the titles', () => {
    const titles = adapter.findTiles(page('search-page')).map((t) => t.title);
    expect(titles).not.toContainEqual(expect.stringMatching(/Disney\+ Original|Hulu/));
  });

  it('puts the badge on the picture inside the card', () => {
    const [tile] = adapter.findTiles(page('category-page'));
    expect(adapter.badgeAnchor!(tile!)).toBe(tile!.element.firstElementChild);
  });
});

describe("Disney+'s own data beats the card label", () => {
  const VAIANA = '46bee9e1-869a-4a04-a145-de2c28552866';

  it('uses the title, type and year from the data', () => {
    const catalog = createDisneyCatalog();
    catalog.add([{ id: VAIANA, type: 'movie', title: 'Vaiana', year: 2026 }]);
    const tile = createDisneyAdapter(catalog)
      .findTiles(page('category-page'))
      .find((t) => t.serviceId === VAIANA)!;
    expect(tile).toMatchObject({ title: 'Vaiana', type: 'movie', year: 2026, rawTitle: 'Vaiana' });
  });

  it('skips sports events', () => {
    const catalog = createDisneyCatalog();
    catalog.add([{ id: VAIANA, type: 'event', title: 'Some match' }]);
    const tiles = createDisneyAdapter(catalog).findTiles(page('category-page'));
    expect(tiles.find((t) => t.serviceId === VAIANA)).toBeUndefined();
  });
});

describe('Continue watching and the active profile (synthetic: removed from the fixtures)', () => {
  // Modelled on the raw page: a card with a <progress> and a label naming the season.
  const html = `
    <header><button data-testid="dropdown-active-profile"><img alt=""><p>Alex</p></button></header>
    <span data-testid="cw-set-item-wrapper">
      <a data-testid="set-item" data-item-id="11111111-1111-4111-8111-111111111111"
         href="/nl-nl/browse/entity-11111111-1111-4111-8111-111111111111"
         aria-label="Family Guy Seizoen 24, aflevering 14, Let the Goodtimes Walk Nog 22 minuten">
        <div data-testid="set-item-tile"><div><img></div><div><progress max="100" value="37"></progress></div></div>
      </a>
    </span>`;
  const doc = new DOMParser().parseFromString(html, 'text/html');

  it('reads the progress bar and sees a series', () => {
    expect(adapter.findTiles(doc)[0]).toMatchObject({
      title: 'Family Guy',
      type: 'series',
      progress: 37,
    });
  });

  it('reads the active profile name', () => {
    expect(adapter.activeProfile!(doc)).toBe('Alex');
    expect(adapter.activeProfile!(page('home-page'))).toBeNull(); // removed by the cleaner
  });
});

describe('disneyAdapter.readDetail (detail pages)', () => {
  const SERIES = 'f1bf2db1-d201-4c1f-8b4b-3e8cc79a85f6';
  const url = (id: string) => new URL(`https://www.disneyplus.com/nl-nl/browse/entity-${id}`);

  it('reads a series page: season and episodes (progress added in the test), title from the data', () => {
    const doc = page('series-page');
    const episodes = [...doc.querySelectorAll('a[data-testid="set-item"]')].filter((a) =>
      /\/play\//.test(a.getAttribute('href') ?? ''),
    );
    episodes.forEach((a, i) => {
      const bar = doc.createElement('progress');
      bar.setAttribute('max', '100');
      bar.setAttribute('value', i < 2 ? '100' : '0');
      a.append(bar);
    });
    const catalog = createDisneyCatalog();
    catalog.add([{ id: SERIES, type: 'series', title: 'Family Guy', year: 1999 }]);
    const info = createDisneyAdapter(catalog).readDetail!(doc, url(SERIES))!;
    expect(info).toMatchObject({ title: 'Family Guy', type: 'series', year: 1999, season: 24 });
    expect(info.episodes!.length).toBe(episodes.length);
    expect(info.episodes!.slice(0, 3)).toEqual([100, 100, 0]);
  });

  it('falls back to the title art and the season dropdown without Disney+ data', () => {
    const info = adapter.readDetail!(page('series-page'), url(SERIES))!;
    expect(info).toMatchObject({ title: 'Family Guy', type: 'series', season: 24 });
  });

  it('reads a film in progress: a bar, or only "minutes left"', () => {
    const doc = page('movie-page');
    const box = doc.createElement('div');
    box.setAttribute('data-testid', 'standard-details-progress');
    const label = doc.createElement('span');
    label.setAttribute('data-testid', 'details-progress-label');
    label.textContent = 'Nog 22 min';
    box.append(label);
    doc.querySelector('main')!.append(box);
    const film = (d: Document) =>
      createDisneyAdapter(createDisneyCatalog()).readDetail!(d, url(SERIES));
    expect(film(doc)).toMatchObject({ type: 'movie', progress: 'started' });

    const bar = doc.createElement('progress');
    bar.setAttribute('max', '100');
    bar.setAttribute('value', '96');
    box.append(bar);
    expect(film(doc)).toMatchObject({ type: 'movie', progress: 96 });
  });

  it('is null away from a detail page', () => {
    expect(
      adapter.readDetail!(page('home-page'), new URL('https://www.disneyplus.com/nl-nl/home')),
    ).toBeNull();
  });
});
