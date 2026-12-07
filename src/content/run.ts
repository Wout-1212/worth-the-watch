import type { ContentScriptContext } from 'wxt/utils/content-script-context';
import { i18n } from '#i18n';
import { buildLabel } from '@/shared/build-info';
import { UI_LOCALE } from '@/shared/locale';
import { sendMessage } from '@/shared/messaging';
import { DEFAULT_SETTINGS, settings, type Settings } from '@/shared/settings';
import type { TileLookup } from '@/shared/lookup-types';
import { claimProfile, profileGuard, type ProfileGuardState } from '@/shared/own-profile';
import {
  historyLeftOut,
  matchesRevision,
  ownStreamingProfiles,
  watchedRevision,
  type OwnProfiles,
} from '@/shared/user-state';
import type { SiteAdapter, TileInfo } from './adapters/types';
import { badgeView, canHaveStatus, removeAllBadges, renderBadge, type BadgeOptions } from './badge';
import { startHistoryImport, type HistoryImport } from './history-import';
import { startHoverCard, type CardContext, type CardOptions } from './hover-card';
import { shouldDetectProgress } from './progress';
import { detailAllowed, detailStatus } from './detail-status';
import { createStatusStore } from './statuses';
import { createWatchlistStore } from './watchlist';
import { startWatcher } from './watcher';
import { startDevInspect } from './dev-inspect';
import { startDevRecord } from './dev-record';

/**
 * Shared content-script entry: every *.content.ts entrypoint calls this with
 * its site's adapter. Adapter (finds tiles) -> watcher (asks the background)
 * -> badge (draws the answer, with the viewer's status) -> hover card.
 *
 * `ctx` is WXT's content-script context. It is invalidated when the extension
 * reloads or updates; everything started here stops then.
 */
export function runContent(adapter: SiteAdapter, ctx: ContentScriptContext): void {
  if (!adapter.matches(new URL(location.href))) return;

  const t = (key: string, substitutions?: string[]) =>
    (i18n.t as (key: string, substitutions?: string[]) => string)(key, substitutions);
  const locale = UI_LOCALE;
  const badgeOptions: BadgeOptions = {
    minVotes: DEFAULT_SETTINGS.minVotes,
    locale,
    tracking: DEFAULT_SETTINGS.mode === 'ratingsAndTracking',
    dimWatched: DEFAULT_SETTINGS.dimWatched,
    t,
  };
  const cardOptions = (): CardOptions => ({ locale, tracking: badgeOptions.tracking, t });

  const unrated = import.meta.env.DEV ? unratedLog() : null;

  // Badge host -> its tile, for the hover card. WeakMap: entries go away with the badges.
  const cardContexts = new WeakMap<HTMLElement, CardContext>();

  // Several status answers in a row cause one redraw.
  let redrawTimer: ReturnType<typeof setTimeout> | undefined;
  const redraw = () => {
    clearTimeout(redrawTimer);
    redrawTimer = setTimeout(() => {
      watcher.rerender();
      card.refresh();
    }, 16);
  };

  const statuses = createStatusStore({
    fetch: (tconsts) => sendMessage('status:get', tconsts),
    save: (change) => sendMessage('status:set', change),
    saveDetected: (changes) => sendMessage('status:auto', changes),
    onChange: redraw,
  });

  const watchlist = createWatchlistStore({
    fetch: (tconsts) => sendMessage('watchlist:get', tconsts),
    save: (change) => sendMessage('watchlist:set', change),
    onChange: redraw,
  });

  // Whose streaming profile is this? Automatic tracking only runs on yours.
  // `null` until loaded: until then nothing automatic is reported.
  let ownProfiles: OwnProfiles | null = null;
  const currentProfile = () => adapter.activeProfile?.(document) ?? null;
  const guardState = (): ProfileGuardState =>
    profileGuard(ownProfiles?.[adapter.service], currentProfile());
  let claiming = false;
  let settingsLoaded = false; // ratings-only mode must never claim a profile
  /** Nothing remembered yet: the profile in use now becomes "yours" (tracking mode only). */
  const claimIfUnclaimed = () => {
    const current = currentProfile();
    if (!ownProfiles || !settingsLoaded || !badgeOptions.tracking || claiming || !current) return;
    if (guardState() !== 'unclaimed') return;
    claiming = true;
    claimProfile(adapter.service, current)
      .catch((err: unknown) =>
        console.warn('[Worth The Watch] remembering the profile failed', err),
      )
      .finally(() => (claiming = false));
  };

  const watcher = startWatcher({
    adapter,
    root: document,
    lookup: (queries) => sendMessage('tiles:lookup', queries),
    render: (tile, result) => {
      const anchor = adapter.badgeAnchor?.(tile) ?? tile.element;
      const status =
        badgeOptions.tracking && canHaveStatus(result)
          ? statuses.get(result.match.tconst)
          : undefined;
      // A "Continue watching" progress bar means you started it: Watching.
      // Only on a confident match and on your own streaming profile; the
      // background never lets it override a status you set yourself or
      // downgrade Watched.
      claimIfUnclaimed();
      if (
        ownProfiles &&
        canHaveStatus(result) &&
        shouldDetectProgress(badgeOptions.tracking, guardState(), result, tile)
      ) {
        const profile = currentProfile();
        const url = adapter.titleUrl?.(tile);
        statuses.detected({
          ...(url && { url }),
          tconst: result.match.tconst,
          status: 'watching',
          source: 'progressBar',
          service: adapter.service,
          ...(tile.serviceId && { serviceId: tile.serviceId }),
          ...(profile && { streamingProfile: profile }),
        });
      }
      const host = renderBadge(
        anchor,
        badgeView(
          result,
          badgeOptions,
          tile.title,
          status,
          badgeOptions.tracking && canHaveStatus(result) && watchlist.has(result.match.tconst),
        ),
        adapter.badgePosition,
      );
      if (host) {
        // Where the site's own hover preview lives: the card goes in there.
        const mount = adapter.cardMount?.(tile);
        const url = adapter.titleUrl?.(tile);
        cardContexts.set(host, {
          result,
          tile: tile.element,
          ...(mount && { mount }),
          siteTitle: tile.title,
          rawTitle: tile.rawTitle,
          ...(tile.type && { type: tile.type }),
          service: adapter.service,
          ...(tile.serviceId && { serviceId: tile.serviceId }),
          ...(url && { url }),
        });
      }
      unrated?.add(tile, result);
    },
  });

  const card = startHoverCard({
    doc: document,
    contextOf: (host) => cardContexts.get(host),
    options: cardOptions,
    statusOf: (tconst) => statuses.get(tconst),
    setStatus: (change) => statuses.set(change),
    listedOf: (tconst) => watchlist.has(tconst),
    setListed: (change) => watchlist.set(change),
    previewMatch: (tconst) => sendMessage('match:preview', tconst),
    saveMatch: (fix) => sendMessage('match:set', fix),
    clearMatch: (key) => sendMessage('match:clear', key),
  });

  // Settings can change while the page is open (dashboard in another tab).
  const applySettings = (value: Settings) => {
    badgeOptions.minVotes = value.minVotes;
    badgeOptions.tracking = value.mode === 'ratingsAndTracking';
    badgeOptions.dimWatched = value.dimWatched;
    settingsLoaded = true;
    claimIfUnclaimed();
    watcher.rerender();
    card.refresh();
    syncHistory();
  };

  // On the service's watch-history page: offer an import (tracking mode only).
  // Started after the settings are known, so it never flashes in ratings-only mode.
  let historyImport: HistoryImport | null = null;
  const syncHistory = () => {
    const source = adapter.history;
    const wanted = !!source && badgeOptions.tracking && source.matches(new URL(location.href));
    if (wanted && !historyImport) {
      historyImport = startHistoryImport({
        doc: document,
        source: source!,
        service: adapter.service,
        lookup: (queries) => sendMessage('tiles:lookup', queries),
        save: (changes) => sendMessage('status:auto', changes),
        t,
        loadLeftOut: () => historyLeftOut.getValue(),
        saveLeftOut: (tconsts) => historyLeftOut.setValue(tconsts),
        profile: () => ({
          state: guardState(),
          current: currentProfile(),
          own: ownProfiles?.[adapter.service]?.name ?? null,
        }),
        claimProfile: async () => {
          const current = currentProfile();
          if (current) await claimProfile(adapter.service, current);
        },
      });
    } else if (!wanted && historyImport) {
      historyImport.stop();
      historyImport = null;
    }
  };
  // Streaming sites are single-page apps: the URL changes without a reload.
  ctx.addEventListener(window, 'wxt:locationchange', syncHistory);

  void settings.getValue().then(applySettings);
  const unwatchSettings = settings.watch(applySettings);

  // Your profile is known (or changed in the dashboard / on another tab): progress
  // bars skipped so far get their chance now (each is reported once per page).
  const applyOwnProfiles = (value: OwnProfiles) => {
    ownProfiles = value;
    claimIfUnclaimed();
    watcher.rerender();
    historyImport?.refresh();
  };
  void ownStreamingProfiles.getValue().then(applyOwnProfiles);
  const unwatchProfiles = ownStreamingProfiles.watch(applyOwnProfiles);

  // A status or the watchlist changed (in this tab or another one): re-read them.
  const unwatchRevision = watchedRevision.watch(() => {
    void statuses.refresh();
    void watchlist.refresh();
  });

  // A match was fixed or undone (in this tab or another one): look the tiles up again.
  const unwatchMatches = matchesRevision.watch(() => {
    watcher.relookup();
    card.refresh();
  });

  console.info(`[Worth The Watch] ${adapter.service}: watching for tiles (${buildLabel()})`);
  if (import.meta.env.DEV) logTiles(adapter);
  const stopInspect = import.meta.env.DEV ? startDevInspect() : null;
  const stopRecord = import.meta.env.DEV ? startDevRecord(adapter.service) : null;
  // Data the site provides besides the page (Disney+): titles may read differently now.
  const disconnect = adapter.connect?.(() => {
    watcher.rescan();
    scheduleDetail();
  });

  // A title's detail page: its progress (film, or the episodes of the season
  // shown) can set a status (src/content/detail-status.ts). Read again when
  // the page changes: episodes load late, seasons get switched, the site
  // navigates without a reload.
  let detailTimer: ReturnType<typeof setTimeout> | undefined;
  let lastDetail = '';
  const readDetail = async () => {
    const info = adapter.readDetail?.(document, new URL(location.href));
    if (!info || !ownProfiles || !settingsLoaded) return;
    const key = JSON.stringify(info);
    if (key === lastDetail) return; // nothing new on the page
    lastDetail = key;
    const [result] = await sendMessage('tiles:lookup', [
      {
        key: 'detail',
        service: adapter.service,
        ...(adapter.stableIds && info.serviceId && { serviceId: info.serviceId }),
        title: info.title,
        altTitles: info.altTitles,
        type: info.type,
        ...(info.year && { year: info.year }),
      },
    ]).catch(() => [undefined]);
    if (!result || !detailAllowed(badgeOptions.tracking, guardState(), result)) return;
    const decision = detailStatus(info, result.match);
    if (import.meta.env.DEV) {
      console.info(
        `[Worth The Watch] detail: ${info.rawTitle} → ${result.match.title} (${result.match.tconst}): ${
          decision ? `${decision.reason} → ${decision.status}` : 'no progress'
        }`,
      );
    }
    if (!decision) return;
    const profile = currentProfile();
    statuses.detected({
      tconst: result.match.tconst,
      status: decision.status,
      source: 'detailPage',
      service: adapter.service,
      ...(decision.seenThrough && { seenThrough: decision.seenThrough }),
      ...(info.serviceId && { serviceId: info.serviceId }),
      ...(profile && { streamingProfile: profile }),
    });
  };
  function scheduleDetail(): void {
    if (!adapter.readDetail) return;
    clearTimeout(detailTimer);
    detailTimer = setTimeout(() => void readDetail(), 800);
  }
  const detailObserver = adapter.readDetail ? new MutationObserver(scheduleDetail) : null;
  detailObserver?.observe(document.body ?? document.documentElement, {
    childList: true,
    subtree: true,
  });
  ctx.addEventListener(window, 'wxt:locationchange', () => {
    lastDetail = '';
    scheduleDetail();
  });
  scheduleDetail();

  ctx.onInvalidated(() => {
    watcher.stop();
    card.stop();
    historyImport?.stop();
    statuses.stop();
    watchlist.stop();
    clearTimeout(redrawTimer);
    unwatchSettings();
    unwatchRevision();
    unwatchMatches();
    unwatchProfiles();
    stopInspect?.();
    stopRecord?.();
    disconnect?.();
    detailObserver?.disconnect();
    clearTimeout(detailTimer);
    removeAllBadges(document);
  });
}

/**
 * Dev builds only: a summary after every burst of lookups ("38 tiles looked
 * up: 36 rated, 1 IMDb ?, 1 no match") and, when there are any, a table of
 * the tiles without a rating with the reason. Copy it to see which titles
 * fail and why. Tiles are only looked up near the screen: scroll to see more.
 */
function unratedLog() {
  const states = new Map<string, TileLookup['state']>(); // raw title -> state
  const unrated = new Map<string, Record<string, string | number>>();
  let timer: ReturnType<typeof setTimeout> | undefined;

  const print = () => {
    const count = (s: TileLookup['state']) => [...states.values()].filter((v) => v === s).length;
    console.info(
      `[Worth The Watch] ${states.size} tiles looked up: ${count('rated')} rated, ` +
        `${count('uncertain')} IMDb ?, ${count('none')} no match` +
        (count('noData')
          ? `, ${count('noData')} without IMDb data (build it in the dashboard)`
          : ''),
    );
    if (unrated.size) console.table([...unrated.values()]);
  };

  return {
    add(tile: TileInfo, result: TileLookup) {
      if (states.get(tile.rawTitle) === result.state) return;
      states.set(tile.rawTitle, result.state);
      if (result.state === 'uncertain' || result.state === 'none') {
        const guess = result.state === 'uncertain' ? result.match : null;
        unrated.set(tile.rawTitle, {
          raw: tile.rawTitle,
          searched: [tile.title, ...tile.altTitles].join(' | '),
          type: tile.type ?? '',
          year: tile.year ?? '',
          state: result.state,
          guess: guess ? `${guess.title} (${guess.year || '?'}) ${guess.tconst}` : '',
          votes: guess?.votes ?? '',
          reason: result.state === 'uncertain' ? result.reason : 'no IMDb title with this name',
        });
      }
      clearTimeout(timer);
      timer = setTimeout(print, 1000);
    },
  };
}

/** Dev builds only (`pnpm dev`): what the adapter read, collapsed to keep the console readable. */
function logTiles(adapter: SiteAdapter): void {
  const tiles = adapter.findTiles(document);
  if (!tiles.length) return;
  console.groupCollapsed(`[Worth The Watch] ${tiles.length} tiles read (click to open)`);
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
  console.groupEnd();
}
