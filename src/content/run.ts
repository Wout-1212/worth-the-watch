import type { ContentScriptContext } from 'wxt/utils/content-script-context';
import type { SiteAdapter } from './adapters/types';

/**
 * Shared content-script entry: every *.content.ts entrypoint calls this with
 * its site's adapter. The page watcher, badges and hover card plug in here.
 *
 * `ctx` is WXT's content-script context. It is invalidated when the extension
 * reloads or updates, so observers and timers should be tied to it.
 */
export function runContent(adapter: SiteAdapter, ctx: ContentScriptContext): void {
  if (!adapter.matches(new URL(location.href))) return;

  const tiles = adapter.findTiles(document);
  console.info(`[Worth The Watch] ${adapter.service}: loaded, ${tiles.length} tiles found`);

  // Dev builds only (`pnpm dev`): show what the adapter read, to check it on the live site.
  if (import.meta.env.DEV && tiles.length) {
    console.table(
      tiles.map((t) => ({
        raw: t.rawTitle,
        title: t.title,
        alt: t.altTitles.join(' | '),
        type: t.type,
        season: t.season ?? '',
        progress: t.progress?.toFixed(1) ?? '',
        id: t.serviceId ?? '(none)',
      })),
    );
  }

  ctx.onInvalidated(() => {
    console.info(`[Worth The Watch] ${adapter.service}: extension reloaded, stopping`);
  });
}
