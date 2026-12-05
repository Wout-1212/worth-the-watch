import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isPlausibleTitle, netflixAdapter } from '@/content/adapters/netflix';

/** Cleaned Netflix pages (scripts/clean-fixture.mjs): no profile, no personalised rows. */
function page(name: string): Document {
  const html = readFileSync(`tests/fixtures/netflix/${name}.html`, 'utf8');
  return new DOMParser().parseFromString(html, 'text/html');
}

function doc(html: string): Document {
  return new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
}

describe('netflixAdapter.matches', () => {
  it('handles netflix.com pages', () => {
    expect(netflixAdapter.matches(new URL('https://www.netflix.com/browse'))).toBe(true);
  });

  it('ignores other sites', () => {
    expect(netflixAdapter.matches(new URL('https://www.primevideo.com/'))).toBe(false);
    expect(netflixAdapter.matches(new URL('https://netflix.com.evil.example/'))).toBe(false);
  });
});

describe('netflixAdapter.findTiles on saved pages', () => {
  const home = page('browse');
  const tiles = netflixAdapter.findTiles(home);
  const kinds = (d: Document) => [...d.querySelectorAll('a[data-uia$="-card"]')];

  it('finds a tile for every title card, with the Netflix id from ?jbv=', () => {
    expect(tiles.length).toBeGreaterThan(100);
    for (const t of tiles) {
      expect(t.serviceId).toMatch(/^\d{5,}$/);
      expect(t.title.length).toBeGreaterThan(0);
      expect(t.element.matches('a')).toBe(true); // the tile is the link itself
    }
    expect(tiles[0]).toMatchObject({ serviceId: '82716763', title: 'Seal Team' });
  });

  it('includes the Top 10 (ranked) cards', () => {
    const ranked = tiles.filter((t) => t.element.getAttribute('data-uia') === 'ranked-card');
    expect(ranked.length).toBeGreaterThan(5);
  });

  it('skips Netflix Games and episode tiles (not titles on IMDb)', () => {
    const cards = kinds(home);
    expect(cards.some((c) => c.getAttribute('data-uia') === 'cloud-game-card')).toBe(true);
    expect(cards.some((c) => c.getAttribute('data-uia') === 'episodic-card')).toBe(true);
    for (const t of tiles) {
      expect(['cloud-game-card', 'episodic-card']).not.toContain(
        t.element.getAttribute('data-uia'),
      );
    }
    expect(tiles).toHaveLength(
      cards.filter(
        (c) => !['cloud-game-card', 'episodic-card'].includes(c.getAttribute('data-uia')!),
      ).length,
    );
  });

  it('reads search results', () => {
    const results = netflixAdapter.findTiles(page('search'));
    expect(results.length).toBeGreaterThan(50);
    for (const t of results) expect(t.serviceId).toMatch(/^\d{5,}$/);
  });

  it('reads a genre page too', () => {
    const genre = netflixAdapter.findTiles(page('browse-genre'));
    expect(genre.length).toBeGreaterThan(30);
  });
});

describe('netflixAdapter.findTiles on small pieces', () => {
  it('reads the id from /watch/ links too', () => {
    const html = `<a href="/watch/80100172?tctx=1" aria-label="Narcos"></a>`;
    expect(netflixAdapter.findTiles(doc(html))[0]).toMatchObject({
      serviceId: '80100172',
      title: 'Narcos',
    });
  });

  it('skips play buttons and links without an id or a usable title', () => {
    const html = `
      <button><a href="/watch/1" aria-label="Play"></a></button>
      <a href="/watch/" aria-label="X"></a>
      <a href="/browse?jbv=9" aria-label="98% Match"></a>`;
    expect(netflixAdapter.findTiles(doc(html))).toHaveLength(0);
  });

  it('turns "Title: Season 2" into a series tile', () => {
    const html = `<a href="/browse?jbv=6" aria-label="The Crown: Season 5"></a>`;
    expect(netflixAdapter.findTiles(doc(html))[0]).toMatchObject({
      title: 'The Crown',
      season: 5,
      type: 'series',
    });
  });

  it('finds the tile when the page adds just that link', () => {
    const root = doc(`<a href="/browse?jbv=7" aria-label="Narcos"></a>`).querySelector('a')!;
    expect(netflixAdapter.findTiles(root)).toHaveLength(1);
  });
});

describe('netflixAdapter.activeProfile', () => {
  it('is the alt text of the avatar in the account menu', () => {
    const html = `<button data-uia="navigation+profile-menu+trigger"><img alt="Sam" src="x"></button>`;
    expect(netflixAdapter.activeProfile!(doc(html))).toBe('Sam');
  });

  it('is null when the menu is not on the page', () => {
    expect(netflixAdapter.activeProfile!(doc('<p>nothing</p>'))).toBeNull();
  });
});

describe('isPlausibleTitle', () => {
  it('rejects controls, scores and counts but not numeric titles', () => {
    for (const t of ['Play', '98% Match', '7.8/10', '37,944 votes', '']) {
      expect(isPlausibleTitle(t)).toBe(false);
    }
    for (const t of ['1883', '24', '9-1-1', 'Dark', 'ER']) expect(isPlausibleTitle(t)).toBe(true);
  });
});

describe('Netflix hover preview and title lightbox (dialogs on top of the page)', () => {
  const dialogOf = (d: Document) => d.querySelector<HTMLElement>('[role="dialog"]')!;
  const at = (path: string) => new URL(`https://www.netflix.com${path}`);

  it('gives the hover preview a tile of its own, with the id from its /title/ link', () => {
    const preview = page('hover-preview');
    const [tile] = netflixAdapter.findTiles(preview);
    expect(tile).toMatchObject({ serviceId: '80002479', element: dialogOf(preview) });
    expect(tile!.title.length).toBeGreaterThan(0);
    // The badge goes in the picture area; our card inside the dialog, so the preview stays open.
    expect(netflixAdapter.badgeAnchor!(tile!).getAttribute('data-uia')).toBe(
      'previewModal--player_container',
    );
    expect(netflixAdapter.cardMount!(tile!)).toBe(tile!.element);
  });

  it('does not use the play button id (an episode id for a series)', () => {
    const series = page('lightbox-series');
    const [tile] = netflixAdapter.findTiles(series);
    expect(series.querySelector('a[data-uia="play-button"]')).not.toBeNull();
    expect(tile!.serviceId).toBeUndefined();
    expect(tile!.type).toBe('series');
  });

  it('reads a film lightbox: title, year, kind, and the id from ?jbv=', () => {
    const film = page('lightbox-film');
    const info = netflixAdapter.readDetail!(film, at('/browse?jbv=82647423'));
    expect(info).toMatchObject({ type: 'movie', serviceId: '82647423' });
    expect(info!.title.length).toBeGreaterThan(0);
    expect(info!.year).toBeGreaterThan(1900);
    expect(info!.progress).toBeUndefined(); // the fixture has no viewing progress
    expect(netflixAdapter.readDetail!(film, at('/browse'))!.serviceId).toBeUndefined();
  });

  it('reads the progress bar of a started film', () => {
    const film = page('lightbox-film');
    dialogOf(film).querySelector('[data-uia="previewModal--player_container"]')!.insertAdjacentHTML(
      'beforeend',
      // Shape taken from a real recording.
      `<div class="previewModal-title-progress"><div class="progress "><span class="progress-bar"><span role="presentation" class="progress-completed" style="width: 61%;"></span></span><span class="summary">89&nbsp;van&nbsp;145m</span></div></div>`,
    );
    expect(netflixAdapter.readDetail!(film, at('/browse'))!.progress).toBe(61);
  });

  it('reads the episodes of a series lightbox and how far each is', () => {
    const series = page('lightbox-series');
    const before = netflixAdapter.readDetail!(series, at('/browse'))!;
    expect(before).toMatchObject({ type: 'series', season: 1 });
    expect(before.episodes).toHaveLength(7);
    expect(before.episodes!.every((p) => p === 0)).toBe(true);

    const first = series.querySelector('.episode-item')!;
    first.insertAdjacentHTML(
      'beforeend',
      `<progress class="titleCard-progress" max="1" value="0.44179389312977096"></progress>`,
    );
    const after = netflixAdapter.readDetail!(series, at('/browse'))!;
    expect(Math.round(after.episodes![0]!)).toBe(44);
    expect(after.episodes!.slice(1).every((p) => p === 0)).toBe(true);
  });

  it('reads the shown season of a series with several (the dropdown says which)', () => {
    const series = page('lightbox-multiseason');
    const info = netflixAdapter.readDetail!(series, at('/browse'))!;
    expect(info).toMatchObject({ type: 'series', season: 1 });
    expect(info.episodes).toHaveLength(10);
    expect(series.querySelector('[data-uia="dropdown-toggle"]')!.textContent).toBe('Seizoen 1');

    // Viewing progress is stripped from fixtures; same shape as a real recording.
    const items = series.querySelectorAll('.episode-item');
    items[0]!.insertAdjacentHTML('beforeend', '<progress max="1" value="0.9785"></progress>');
    items[8]!.insertAdjacentHTML('beforeend', '<progress max="1" value="0.5655"></progress>');
    const after = netflixAdapter.readDetail!(series, at('/browse'))!.episodes!;
    expect(after.map(Math.round)).toEqual([98, 0, 0, 0, 0, 0, 0, 0, 57, 0]);
  });

  it('has no lightbox on a plain browse page', () => {
    expect(netflixAdapter.readDetail!(page('browse'), at('/browse'))).toBeNull();
  });
});
