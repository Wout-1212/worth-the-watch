import { browser } from 'wxt/browser';
import type { ContentScriptContext } from 'wxt/utils/content-script-context';
import { i18n } from '#i18n';
import { sendMessage } from '@/shared/messaging';
import { DEFAULT_SETTINGS, settings } from '@/shared/settings';
import type { TileLookup } from '@/shared/lookup-types';
import type { SiteAdapter, TileInfo } from './adapters/types';
import { badgeView, removeAllBadges, renderBadge, type BadgeOptions } from './badge';
import { startWatcher } from './watcher';

/**
 * Shared content-script entry: every *.content.ts entrypoint calls this with
 * its site's adapter. Adapter (finds tiles) -> watcher (asks the background)
 * -> badge (draws the answer).
 *
 * `ctx` is WXT's content-script context. It is invalidated when the extension
 * reloads or updates; everything started here stops then.
 */
export function runContent(adapter: SiteAdapter, ctx: ContentScriptContext): void {
  if (!adapter.matches(new URL(location.href))) return;

  const badgeOptions: BadgeOptions = {
    minVotes: DEFAULT_SETTINGS.minVotes,
    locale: browser.i18n.getUILanguage(),
    t: (key, substitutions) =>
      (i18n.t as (key: string, substitutions?: string[]) => string)(key, substitutions),
  };

  const unrated = import.meta.env.DEV ? unratedLog() : null;

  const watcher = startWatcher({
    adapter,
    root: document,
    lookup: (queries) => sendMessage('tiles:lookup', queries),
    render: (tile, result) => {
      const anchor = adapter.badgeAnchor?.(tile) ?? tile.element;
      renderBadge(anchor, badgeView(result, badgeOptions), adapter.badgePosition);
      unrated?.add(tile, result);
    },
  });

  // Settings can change while the page is open (dashboard in another tab).
  const applySettings = (value: { minVotes: number }) => {
    badgeOptions.minVotes = value.minVotes;
    watcher.rerender();
  };
  void settings.getValue().then(applySettings);
  const unwatchSettings = settings.watch(applySettings);

  console.info(`[Worth The Watch] ${adapter.service}: watching for tiles`);
  if (import.meta.env.DEV) logTiles(adapter);

  ctx.onInvalidated(() => {
    watcher.stop();
    unwatchSettings();
    removeAllBadges(document);
  });
}

/**
 * Dev builds only: every tile that got no rating (IMDb ? or nothing), with
 * the reason, printed as one table a second after the last new one. Copy it
 * to see which titles fail and why.
 */
function unratedLog() {
  const rows = new Map<string, Record<string, string | number>>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  return {
    add(tile: TileInfo, result: TileLookup) {
      if (result.state === 'rated' || rows.has(tile.rawTitle)) return;
      const guess = result.state === 'uncertain' ? result.match : null;
      rows.set(tile.rawTitle, {
        raw: tile.rawTitle,
        searched: [tile.title, ...tile.altTitles].join(' | '),
        type: tile.type ?? '',
        year: tile.year ?? '',
        state: result.state,
        guess: guess ? `${guess.title} (${guess.year || '?'}) ${guess.tconst}` : '',
        votes: guess?.votes ?? '',
        reason: result.state === 'uncertain' ? result.reason : 'no IMDb title with this name',
      });
      clearTimeout(timer);
      timer = setTimeout(() => {
        console.info(`[Worth The Watch] ${rows.size} tiles without a rating so far:`);
        console.table([...rows.values()]);
      }, 1000);
    },
  };
}

/** Dev builds only (`pnpm dev`): what the adapter read, to check it on the live site. */
function logTiles(adapter: SiteAdapter): void {
  const tiles = adapter.findTiles(document);
  if (!tiles.length) return;
  console.table(
    tiles.map((t) => ({
      raw: t.rawTitle,
      title: t.title,
      alt: t.altTitles.join(' | '),
      type: t.type,
      year: t.year ?? '',
      season: t.season ?? '',
      progress: t.progress?.toFixed(1) ?? '',
      id: t.serviceId ?? '(none)',
    })),
  );
}
