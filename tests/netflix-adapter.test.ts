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
