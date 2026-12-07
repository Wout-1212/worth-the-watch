import { createDisneyCatalog, READY_MESSAGE, validTitles, type DisneyCatalog } from './disney-data';
import { parseCardLabel, parseDisneyTitle } from './disney-title';
import { pageLink } from './links';
import type { DetailInfo, SiteAdapter, TileInfo } from './types';

/**
 * Disney+ adapter (docs/ADAPTERS.md, "Disney+"; verified on saved pages
 * 2026-11-28, tests/fixtures/disney/).
 *
 * Every title card is `a[data-testid="set-item"]` with `data-item-id` (the
 * title's id) and a link to /browse/entity-<id>: rows, the carousel at the
 * top, category grids, search results, suggestions and Continue watching.
 * Episode lists on a series page have no such link: no badge there (no
 * episode ratings in our data).
 *
 * Title, type and year come from Disney+'s own data (disney-data.ts), read in
 * the page by src/entrypoints/disney-data.content.ts. Until that has arrived
 * for a card, its aria-label is the fallback (a sentence in the interface
 * language: Dutch and English understood).
 */

const CARD = 'a[data-testid="set-item"][data-item-id]';
const DETAIL_PAGE = /\/browse\/entity-([0-9a-f-]{36})/i;
const SEASON = /(?:Seizoen|Season|Saison|Staffel|Temporada)\s*(\d+)/i;
const ENTITY_LINK = /\/browse\/entity-[0-9a-f-]{36}/i;

/** nodeType instead of `instanceof HTMLElement`: works across frames (and in tests). */
const isElement = (node: ParentNode): node is HTMLElement => (node as Node).nodeType === 1;

export function createDisneyAdapter(catalog: DisneyCatalog = createDisneyCatalog()): SiteAdapter {
  return {
    service: 'disney',
    stableIds: true,

    matches(url) {
      return url.hostname === 'www.disneyplus.com';
    },

    findTiles(root) {
      const tiles: TileInfo[] = [];
      const cards = [...root.querySelectorAll<HTMLElement>(CARD)];
      if (isElement(root) && root.matches(CARD)) cards.unshift(root);

      for (const element of cards) {
        if (!ENTITY_LINK.test(element.getAttribute('href') ?? '')) continue;
        const id = element.getAttribute('data-item-id')!;
        const known = catalog.get(id);
        if (known?.type === 'event') continue; // sports: not on IMDb as films or series

        const label = parseCardLabel(element.getAttribute('aria-label') ?? '');
        const rawTitle = known?.title ?? label.title;
        if (!rawTitle) continue;
        const parsed = parseDisneyTitle(rawTitle);

        const type = known?.type ?? (label.series ? 'series' : undefined);
        const year = known?.year ?? parsed.year ?? label.year;
        const tile: TileInfo = {
          element,
          serviceId: id,
          title: parsed.title,
          altTitles: parsed.altTitles,
          rawTitle,
          ...(type && { type }),
          ...(year && { year }),
        };

        // Continue watching: <progress max="100" value="…">.
        const bar = element.querySelector('progress');
        if (bar) {
          const max = Number(bar.getAttribute('max')) || 100;
          const progress = (Number(bar.getAttribute('value')) / max) * 100;
          if (Number.isFinite(progress) && progress > 0) tile.progress = progress;
        }
        tiles.push(tile);
      }
      return tiles;
    },

    // The card's picture container (the first element inside the link).
    badgeAnchor(tile) {
      return tile.element.querySelector<HTMLElement>(':scope > div') ?? tile.element;
    },

    // Disney+ puts its own badges ("badge-slot-2") on the artwork too; the
    // corner is checked live (docs/ADAPTERS.md).
    badgePosition: 'top-left',

    titleUrl(tile) {
      return pageLink(tile.element, tile.element.getAttribute('href'));
    },

    // Rows are virtualised: a card element can be reused for another title.
    observedAttributes: ['data-item-id', 'aria-label'],

    // A title's page: /browse/entity-<id>. Title, type and year from Disney+'s
    // data for that page (its subject is that entity); the title art's alt as
    // fallback. Episodes = cards linking to /play/<id>, each with
    // <progress max="100" value="…">; the season shown is the season dropdown's
    // text ("Seizoen 3"). A film in progress: <progress> in
    // standard-details-progress, or only "Nog 22 min" (details-progress-label).
    readDetail(doc, url) {
      const id = DETAIL_PAGE.exec(url.pathname)?.[1]?.toLowerCase();
      if (!id) return null;
      const known = catalog.get(id);
      if (known?.type === 'event') return null;
      const art = doc.querySelector('[data-testid="details-title-treatment"] img');
      const rawTitle = known?.title ?? art?.getAttribute('alt')?.trim() ?? '';
      if (!rawTitle) return null;
      const parsed = parseDisneyTitle(rawTitle);

      const seasonText =
        doc.querySelector('main [data-testid="dropdown-button"]')?.textContent ?? '';
      const episodes = [...doc.querySelectorAll<HTMLElement>('a[data-testid="set-item"]')].filter(
        (a) => /\/play\//.test(a.getAttribute('href') ?? ''),
      );
      const type = known?.type ?? (SEASON.test(seasonText) || episodes.length ? 'series' : 'movie');
      const year = known?.year ?? parsed.year;
      const info: DetailInfo = {
        serviceId: id,
        title: parsed.title,
        altTitles: parsed.altTitles,
        rawTitle,
        type,
        ...(year && { year }),
      };
      const percent = (bar: Element | null) => {
        if (!bar) return 0;
        const max = Number(bar.getAttribute('max')) || 100;
        const value = (Number(bar.getAttribute('value')) / max) * 100;
        return Number.isFinite(value) ? value : 0;
      };
      if (type === 'series') {
        info.season = Number(SEASON.exec(seasonText)?.[1] ?? 1);
        info.episodes = episodes.map((a) => percent(a.querySelector('progress')));
      } else {
        const bar = doc.querySelector('[data-testid="standard-details-progress"] progress');
        if (bar) info.progress = percent(bar);
        else if (doc.querySelector('[data-testid="details-progress-label"]'))
          info.progress = 'started';
      }
      return info;
    },

    activeProfile(doc) {
      const name = doc.querySelector('[data-testid="dropdown-active-profile"] p')?.textContent;
      return name?.trim() || null;
    },

    connect(onData) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const onMessage = (event: MessageEvent) => {
        if (event.source !== window) return;
        if (catalog.add(validTitles(event.data)) === 0) return;
        // Many titles arrive in bursts (a page = several responses): one rescan.
        clearTimeout(timer);
        timer = setTimeout(onData, 50);
      };
      window.addEventListener('message', onMessage);
      // The page script started earlier and kept what it saw: ask for it.
      window.postMessage({ source: READY_MESSAGE }, window.location.origin);
      return () => {
        clearTimeout(timer);
        window.removeEventListener('message', onMessage);
      };
    },
  };
}

export const disneyAdapter = createDisneyAdapter();
