import { browser } from 'wxt/browser';
import type { ContentScriptContext } from 'wxt/utils/content-script-context';
import { i18n } from '#i18n';
import { sendMessage } from '@/shared/messaging';
import { DEFAULT_SETTINGS, settings } from '@/shared/settings';
import type { SiteAdapter } from './adapters/types';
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

  const watcher = startWatcher({
    adapter,
    root: document,
    lookup: (queries) => sendMessage('tiles:lookup', queries),
    render: (tile, result) => {
      const anchor = adapter.badgeAnchor?.(tile) ?? tile.element;
      renderBadge(anchor, badgeView(result, badgeOptions));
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
