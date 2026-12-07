import { injectScript } from 'wxt/utils/inject-script';
import type { AutoStatusChange, TileLookup, TileQuery } from '@/shared/lookup-types';
import type { ProfileGuardState } from '@/shared/own-profile';
import type { HistoryEntry, HistorySource, ServiceId } from './adapters/types';
import { canHaveStatus } from './badge';
import { PANEL_HOST_CLASS } from './own-nodes';

/**
 * Watch-history import: a small panel on the service's watch-history page.
 *
 *   found N titles ──(load full history)──▶ check matches ──▶ review ──▶ import
 *
 * Nothing is written before the user clicks Import, and only confident
 * matches are imported (films as Watched, series as Watching unless ticked as
 * finished): a guess never becomes a status. Importing twice changes nothing; a
 * status you set yourself is never touched (setStatus).
 *
 * A history lists everything that was played, even for a few seconds, so every
 * title can be left out. Series with a single episode played start left out, and
 * what you untick is remembered for the next import.
 */

export type HistoryMessage =
  | 'historyHeading'
  | 'historyFound'
  | 'historyNothing'
  | 'historyLoadAll'
  | 'historyLoading'
  | 'historyStop'
  | 'historyCheck'
  | 'historyChecking'
  | 'historyRecognised'
  | 'historySeriesHeading'
  | 'historyFilmsHeading'
  | 'historyFinished'
  | 'historyOneEpisode'
  | 'historyLeftOut'
  | 'historyFileHint'
  | 'historyChooseFile'
  | 'historyReading'
  | 'historyFileUnknown'
  | 'historyTickAll'
  | 'historyEnded'
  | 'historyRunning'
  | 'historyAllSeasons'
  | 'historyWholeSeason'
  | 'historySomeSeasons'
  | 'historyNoSeasons'
  | 'historyUntickAll'
  | 'historySkipped'
  | 'historyShowSkipped'
  | 'historyImport'
  | 'historyDone'
  | 'historyDoneNote'
  | 'historyNoData'
  | 'historyFailed'
  | 'historyClose'
  | 'historyProfile'
  | 'historyOtherProfile'
  | 'historyThisIsMine';

export interface ImportPlan {
  /** Confident matches: what Import would write. */
  matched: {
    entry: HistoryEntry;
    tconst: string;
    title: string;
    year: number;
    /** Series: year it ended, 0 = still running. */
    endYear: number;
    /** Series: IMDb episodes per season (index 0 = season 1); empty = unknown. */
    seasons: number[];
  }[];
  /** `IMDb ?`: skipped. */
  uncertain: HistoryEntry[];
  /** No IMDb title with this name: skipped. */
  notFound: HistoryEntry[];
  /** The IMDb data hasn't been downloaded yet. */
  noData: boolean;
}

/** Merge entries that arrive in parts (page data, then scroll loads). */
export function mergeEntries(into: Map<string, HistoryEntry>, entries: HistoryEntry[]): number {
  let added = 0;
  for (const e of entries) {
    const seen = into.get(e.key);
    if (!seen) {
      into.set(e.key, { ...e });
      added++;
      continue;
    }
    if (e.type === 'series') seen.type = 'series';
    seen.episodeIds = [...new Set([...seen.episodeIds, ...e.episodeIds])];
    if (e.watchedAt && (!seen.watchedAt || e.watchedAt < seen.watchedAt)) {
      seen.watchedAt = e.watchedAt;
    }
  }
  return added;
}

export function toQuery(entry: HistoryEntry, service: ServiceId, stableIds = false): TileQuery {
  return {
    key: entry.key,
    service,
    ...(stableIds && entry.serviceId && { serviceId: entry.serviceId }),
    title: entry.title,
    altTitles: entry.altTitles,
    type: entry.type,
    ...(entry.year && { year: entry.year }),
  };
}

export function planImport(entries: HistoryEntry[], answers: TileLookup[]): ImportPlan {
  const byKey = new Map(answers.map((a) => [a.key, a]));
  const plan: ImportPlan = { matched: [], uncertain: [], notFound: [], noData: false };
  for (const entry of entries) {
    const answer = byKey.get(entry.key);
    if (!answer || answer.state === 'noData') {
      plan.noData = true;
      continue;
    }
    const loose = entry.looseName && !(answer.state === 'rated' && answer.fixed);
    if (canHaveStatus(answer) && !loose) {
      const { tconst, title, year, endYear, seasons } = answer.match;
      plan.matched.push({ entry, tconst, title, year, endYear, seasons });
    } else if (answer.state === 'uncertain' || canHaveStatus(answer)) plan.uncertain.push(entry);
    else plan.notFound.push(entry);
  }
  return plan;
}

/**
 * A season counts as seen when the history lists at least this share of the
 * episodes IMDb has for it: not 100%, because services merge or split some
 * episodes (a double pilot as one) and IMDb counts differ slightly.
 */
export const SEASON_SEEN = 0.8;

export interface SeriesSummary {
  tconst: string;
  title: string;
  year: number;
  /** 0 = still running (or unknown). */
  endYear: number;
  /** Seasons IMDb lists episodes for; 0 = unknown (no episodes data). */
  seasonsTotal: number;
  /** Of those, the seasons the history covers (>= SEASON_SEEN of the episodes). */
  seasonsSeen: number;
  /** Ended, and every season seen: suggested as finished (pre-ticked). */
  done: boolean;
  /**
   * One episode played of a series that has more: probably only tried, so it
   * starts left out of the import.
   */
  tried: boolean;
  /** The latest season seen all of; 0 = none. */
  seenThrough: number;
}

/**
 * The series in a plan, one per IMDb title (each season is a separate history
 * entry, all matching the same title), sorted by name, with how much of each
 * you saw: the list the user ticks finished series in.
 */
export function seriesOf(plan: ImportPlan): SeriesSummary[] {
  const groups = new Map<string, ImportPlan['matched']>();
  for (const m of plan.matched) {
    if (m.entry.type !== 'series') continue;
    const group = groups.get(m.tconst);
    if (group) group.push(m);
    else groups.set(m.tconst, [m]);
  }

  const out: SeriesSummary[] = [];
  for (const [tconst, group] of groups) {
    const { title, year, endYear, seasons } = group[0]!;
    // Episodes seen per season number. A title without a season marker is
    // season 1 only when the show has just one season; otherwise it can't count.
    const seen = new Map<number, Set<string>>();
    for (const { entry } of group) {
      const season = entry.season ?? (seasons.length === 1 ? 1 : undefined);
      if (season === undefined) continue;
      const ids = seen.get(season) ?? new Set<string>();
      for (const id of entry.episodeIds) ids.add(id);
      seen.set(season, ids);
    }
    let seasonsTotal = 0;
    let seasonsSeen = 0;
    let seenThrough = 0;
    seasons.forEach((episodes, i) => {
      if (!episodes) return; // IMDb lists a season without episodes: ignore it
      seasonsTotal++;
      if ((seen.get(i + 1)?.size ?? 0) < Math.ceil(episodes * SEASON_SEEN)) return;
      seasonsSeen++;
      seenThrough = i + 1;
    });
    const played = new Set(
      group.flatMap(({ entry }) => entry.episodeIds.map((id) => `${entry.season ?? ''}:${id}`)),
    );
    const episodesTotal = seasons.reduce((sum, n) => sum + n, 0);
    out.push({
      tried: played.size === 1 && episodesTotal !== 1,
      tconst,
      title,
      year,
      endYear,
      seasonsTotal,
      seasonsSeen,
      seenThrough,
      done: endYear > 0 && seasonsTotal > 0 && seasonsSeen === seasonsTotal,
    });
  }
  return out.sort((a, b) => a.title.localeCompare(b.title));
}

/**
 * The statuses an import writes. A film in the history: Watched. A series:
 * Watching (the history shows you started it, not that you finished it),
 * or Watched when the user ticked it as finished.
 *
 * @param finished IMDb ids of the series the user marked as finished.
 * @param streamingProfile The streaming profile whose history this is (stored with each status).
 */
export function importChanges(
  plan: ImportPlan,
  service: ServiceId,
  finished: ReadonlySet<string>,
  streamingProfile?: string,
): AutoStatusChange[] {
  const through = new Map(seriesOf(plan).map((s) => [s.tconst, s.seenThrough]));
  // Two history entries can match the same IMDb title (two seasons): one change, earliest date.
  const byTconst = new Map<string, AutoStatusChange>();
  for (const { entry, tconst } of plan.matched) {
    const status = entry.type === 'movie' || finished.has(tconst) ? 'watched' : 'watching';
    const seen = byTconst.get(tconst);
    if (seen) {
      if (status === 'watched') seen.status = 'watched';
      if (entry.watchedAt && (!seen.watchedAt || entry.watchedAt < seen.watchedAt)) {
        seen.watchedAt = entry.watchedAt;
      }
      continue;
    }
    byTconst.set(tconst, {
      tconst,
      status,
      source: 'history',
      service,
      ...(through.get(tconst) && { seenThrough: through.get(tconst) }),
      ...(entry.serviceId && { serviceId: entry.serviceId }),
      ...(entry.watchedAt && { watchedAt: entry.watchedAt }),
      ...(streamingProfile && { streamingProfile }),
    });
  }
  return [...byTconst.values()];
}

export interface HistoryImportOptions {
  doc: Document;
  source: HistorySource;
  service: ServiceId;
  lookup: (queries: TileQuery[]) => Promise<TileLookup[]>;
  save: (changes: AutoStatusChange[]) => Promise<number>;
  t: (key: HistoryMessage, substitutions?: string[]) => string;
  /** Off in tests (no extension to load the hook from). */
  injectHook?: boolean;
  /** Scroll step while loading the full history. */
  loadStepMs?: number;
  /** Give up loading when nothing new arrived for this long. */
  loadIdleMs?: number;
  /**
   * Whose streaming profile this page shows. The history of someone else's
   * profile is never imported (src/shared/own-profile.ts).
   */
  profile?: () => { state: ProfileGuardState; current: string | null; own: string | null };
  /** "This is my profile": remember the active profile as the user's own. */
  claimProfile?: () => Promise<void>;
  /** The titles (IMDb ids) unticked in earlier imports. */
  loadLeftOut?: () => Promise<string[]>;
  saveLeftOut?: (tconsts: string[]) => Promise<void>;
}

export interface HistoryImport {
  /** Draw again (e.g. after "your" profile changed). */
  refresh(): void;
  stop(): void;
}

const LOOKUP_BATCH = 150;

const CSS = `
:host { all: initial; }
.panel {
  box-sizing: border-box; width: 330px; max-height: 70vh; overflow: auto; padding: 12px 14px;
  border-radius: 10px; background: rgba(24, 24, 27, 0.98); color: #f4f4f5;
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.1), 0 10px 30px rgba(0, 0, 0, 0.6);
  font: 400 13px/1.4 system-ui, -apple-system, "Segoe UI", sans-serif;
}
.head { display: flex; align-items: center; justify-content: space-between; margin: 0 0 8px; }
h2 { margin: 0; font-size: 14px; font-weight: 650; }
h2::before { content: "★ "; color: #f5c518; }
p { margin: 0 0 8px; }
.muted { color: #a1a1aa; }
.actions { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 4px; }
button {
  padding: 6px 10px; border: 1px solid #3f3f46; border-radius: 6px;
  background: #27272a; color: #e4e4e7; font: 500 12px/1.2 inherit; font-family: inherit; cursor: pointer;
}
button:hover { background: #3f3f46; }
button.primary { border-color: #f5c518; background: #f5c518; color: #18181b; }
button.primary:hover { background: #ffd84d; }
button.close { padding: 2px 7px; border: 0; background: transparent; color: #a1a1aa; font-size: 16px; }
label { display: flex; gap: 6px; align-items: center; margin: 0 0 8px; cursor: pointer; }
.list-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 0 0 6px; }
.list-head p { margin: 0; }
.list-head button { flex: none; padding: 3px 8px; }
.list {
  max-height: 160px; overflow: auto; margin: 0 0 8px; padding: 6px 8px;
  border: 1px solid #3f3f46; border-radius: 6px; background: #1f1f23;
}
.row { display: flex; gap: 8px; align-items: flex-start; justify-content: space-between; }
.list label { margin: 0; padding: 4px 0; align-items: flex-start; }
.list input { margin-top: 2px; }
.finished { flex: none; color: #a1a1aa; font-size: 12px; }
button:disabled { opacity: 0.5; cursor: default; }
.year { color: #a1a1aa; }
.note { display: block; color: #a1a1aa; font-size: 12px; }
details { margin: 0 0 8px; color: #a1a1aa; }
summary { cursor: pointer; }
ul { margin: 6px 0 0; padding-left: 18px; }
`;

type State =
  | { kind: 'found' }
  | { kind: 'loading' }
  | { kind: 'reading' }
  | { kind: 'checking' }
  | { kind: 'review'; plan: ImportPlan }
  | { kind: 'done'; changed: number }
  | { kind: 'noData' }
  | { kind: 'failed'; message: string };

export function startHistoryImport({
  doc,
  source,
  service,
  lookup,
  save,
  t,
  injectHook = true,
  loadStepMs = 700,
  loadIdleMs = 20_000,
  profile,
  claimProfile,
  loadLeftOut,
  saveLeftOut,
}: HistoryImportOptions): HistoryImport {
  const win = doc.defaultView ?? window;
  const entries = new Map<string, HistoryEntry>();
  let state: State = { kind: 'found' };
  /** Series (IMDb ids) the user ticked as finished in the review. */
  const finished = new Set<string>();
  /** Series pre-ticked once already: a later "check" never re-ticks what the user unticked. */
  const suggested = new Set<string>();
  /** Left out in an earlier import. */
  let leftOut = new Set<string>();
  /** What the user ticked or unticked in this review: wins over any default. */
  const chosen = new Map<string, boolean>();
  let loadTimer: ReturnType<typeof setInterval> | undefined;
  let lastNewAt = Date.now();

  const host = doc.createElement('div');
  host.className = PANEL_HOST_CLASS;
  for (const [prop, value] of Object.entries({
    position: 'fixed',
    right: '16px',
    bottom: '16px',
    'z-index': '2147483646',
  })) {
    host.style.setProperty(prop, value, 'important');
  }
  const shadow = host.attachShadow({ mode: 'open' });
  const style = doc.createElement('style');
  style.textContent = CSS;
  shadow.append(style);
  doc.body.append(host);

  const add = (found: HistoryEntry[]) => {
    if (mergeEntries(entries, found)) {
      lastNewAt = Date.now();
      if (state.kind === 'found' || state.kind === 'loading') render();
    }
  };

  // Whatever loads later arrives through the hook (the page's own data is read below).
  const onMessage = (event: MessageEvent) => {
    if (event.source !== win || !source.hookMessage) return;
    add(source.hookMessage(event.data));
  };
  win.addEventListener('message', onMessage);
  if (injectHook && source.hookScript) {
    injectScript(source.hookScript, { keepInDom: true }).catch((err: unknown) =>
      console.warn('[Worth The Watch] history hook failed to load', err),
    );
  }

  const stopLoading = () => {
    clearInterval(loadTimer);
    loadTimer = undefined;
  };

  const setState = (next: State) => {
    state = next;
    render();
  };

  const loadAll = () => {
    setState({ kind: 'loading' });
    lastNewAt = Date.now();
    loadTimer = setInterval(() => {
      // Read again too: some pages render more data into the DOM as they go.
      add(source.read(doc));
      if (!source.hasMore(doc) || Date.now() - lastNewAt > loadIdleMs) {
        stopLoading();
        setState({ kind: 'found' });
        return;
      }
      source.loadMore(doc);
    }, loadStepMs);
    source.loadMore(doc);
  };

  const check = async () => {
    stopLoading();
    // Rows the user loaded by hand ("Show more") since the panel opened.
    mergeEntries(entries, source.read(doc));
    setState({ kind: 'checking' });
    try {
      const list = [...entries.values()];
      const answers: TileLookup[] = [];
      for (let i = 0; i < list.length; i += LOOKUP_BATCH) {
        answers.push(
          ...(await lookup(
            list.slice(i, i + LOOKUP_BATCH).map((e) => toQuery(e, service, source.stableIds)),
          )),
        );
      }
      const plan = planImport(list, answers);
      leftOut = new Set(await loadLeftOut?.());
      // Ended series you saw completely start ticked as finished; the user can untick.
      for (const s of seriesOf(plan)) {
        if (s.done && !suggested.has(s.tconst)) finished.add(s.tconst);
        suggested.add(s.tconst);
      }
      setState(plan.noData ? { kind: 'noData' } : { kind: 'review', plan });
    } catch (err) {
      setState({ kind: 'failed', message: String(err) });
    }
  };

  /** Whether a title is ticked for import. */
  const included = (tconst: string, tried = false) =>
    chosen.get(tconst) ?? (!leftOut.has(tconst) && !tried);
  /** The part of the plan that is ticked. */
  const selected = (plan: ImportPlan): ImportPlan => {
    const tried = new Set(
      seriesOf(plan)
        .filter((s) => s.tried)
        .map((s) => s.tconst),
    );
    return {
      ...plan,
      matched: plan.matched.filter((m) => included(m.tconst, tried.has(m.tconst))),
    };
  };

  const useFile = async (file: File) => {
    stopLoading();
    setState({ kind: 'reading' });
    try {
      const found = await source.readFile!(await file.text(), lookup);
      if (!found.length) {
        setState({ kind: 'failed', message: t('historyFileUnknown') });
        return;
      }
      mergeEntries(entries, found);
      await check();
    } catch (err) {
      setState({ kind: 'failed', message: String(err) });
    }
  };

  const runImport = async (plan: ImportPlan) => {
    // Checked again right before writing: the profile may have changed in another tab.
    const who = profile?.();
    if (who?.state === 'other') return render();
    setState({ kind: 'checking' });
    try {
      if (who?.state === 'unclaimed') await claimProfile?.();
      // Only what you unticked yourself is remembered: a series left out for having
      // one episode comes back ticked once you have watched more of it.
      for (const [tconst, on] of chosen) {
        if (on) leftOut.delete(tconst);
        else leftOut.add(tconst);
      }
      await saveLeftOut?.([...leftOut]);
      const changes = importChanges(selected(plan), service, finished, who?.current ?? undefined);
      const changed = await save(changes);
      setState({ kind: 'done', changed });
    } catch (err) {
      setState({ kind: 'failed', message: String(err) });
    }
  };

  // The site may draw the list after the panel opened (Netflix does), or add to
  // it when the user clicks "Show more" themselves: look again when the page changes.
  let rereadTimer: ReturnType<typeof setTimeout> | undefined;
  let offersMore = false;
  const reread = () => {
    rereadTimer = undefined;
    if (state.kind !== 'found') return;
    const added = mergeEntries(entries, source.read(doc));
    if (added || source.hasMore(doc) !== offersMore) render();
  };
  const observer = new MutationObserver(() => {
    // Throttled, not debounced: a page that never stops changing still gets read.
    rereadTimer ??= setTimeout(reread, 300);
  });

  const stop = () => {
    observer.disconnect();
    clearTimeout(rereadTimer);
    stopLoading();
    win.removeEventListener('message', onMessage);
    host.remove();
  };

  // Keep clicks inside the panel (the site shouldn't react to them).
  for (const type of ['click', 'mousedown', 'pointerdown', 'keydown']) {
    host.addEventListener(type, (e) => e.stopPropagation());
  }

  /** "ended 2013 · all 5 seasons", "still running · 3 of 4 seasons". */
  function seriesNote(s: SeriesSummary): string {
    const parts = [s.endYear ? t('historyEnded', [String(s.endYear)]) : t('historyRunning')];
    if (s.seasonsTotal) {
      if (s.seasonsSeen < s.seasonsTotal) {
        parts.push(t('historySomeSeasons', [String(s.seasonsSeen), String(s.seasonsTotal)]));
      } else if (s.seasonsTotal === 1) parts.push(t('historyWholeSeason'));
      else parts.push(t('historyAllSeasons', [String(s.seasonsTotal)]));
    }
    return parts.join(' · ');
  }

  function render(): void {
    shadow.querySelector('.panel')?.remove();
    const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', cls = '') => {
      const node = doc.createElement(tag);
      if (text) node.textContent = text;
      if (cls) node.className = cls;
      return node;
    };
    const button = (text: string, onClick: () => void, cls = '') => {
      const b = el('button', text, cls);
      b.type = 'button';
      b.addEventListener('click', onClick);
      return b;
    };

    const panel = el('div', '', 'panel');
    const head = el('div', '', 'head');
    const close = button('×', stop, 'close');
    close.setAttribute('aria-label', t('historyClose'));
    head.append(el('h2', t('historyHeading')), close);
    panel.append(head);
    const actions = el('div', '', 'actions');
    const n = String(entries.size);

    // Always show whose history this is (also on your own profile).
    const who = profile?.();
    if (who?.current) panel.append(el('p', t('historyProfile', [who.current]), 'muted'));

    // Someone else's profile: explain, and offer to make it yours. No import.
    const blocked = who?.state === 'other' && (state.kind === 'found' || state.kind === 'review');
    if (blocked) {
      panel.append(el('p', t('historyOtherProfile', [who.current ?? '?', who.own ?? '?'])));
      actions.append(
        button(t('historyThisIsMine'), () => void claimProfile?.().then(render), 'primary'),
      );
      panel.append(actions);
      shadow.append(panel);
      return;
    }

    switch (state.kind) {
      case 'found':
        if (!entries.size) panel.append(el('p', t('historyNothing'), 'muted'));
        else panel.append(el('p', t('historyFound', [n])));
        offersMore = source.hasMore(doc);
        if (offersMore) actions.append(button(t('historyLoadAll'), loadAll));
        if (entries.size) actions.append(button(t('historyCheck'), () => void check(), 'primary'));
        if (source.readFile) {
          const input = el('input');
          input.type = 'file';
          input.accept = '.csv,text/csv';
          input.hidden = true;
          input.addEventListener('change', () => {
            const file = input.files?.[0];
            if (file) void useFile(file);
          });
          panel.append(el('p', t('historyFileHint'), 'muted'), input);
          actions.append(button(t('historyChooseFile'), () => input.click()));
        }
        break;
      case 'loading':
        panel.append(el('p', t('historyLoading', [n])));
        actions.append(
          button(t('historyStop'), () => {
            stopLoading();
            setState({ kind: 'found' });
          }),
        );
        break;
      case 'reading':
        panel.append(el('p', t('historyReading'), 'muted'));
        break;
      case 'checking':
        panel.append(el('p', t('historyChecking', [n]), 'muted'));
        break;
      case 'review': {
        const { plan } = state;
        const series = seriesOf(plan);
        const seriesIds = new Set(series.map((x) => x.tconst));
        const films = [
          ...new Map(
            plan.matched.filter((m) => !seriesIds.has(m.tconst)).map((m) => [m.tconst, m]),
          ).values(),
        ].sort((a, b) => a.title.localeCompare(b.title));

        // Updated in place when a box is ticked: re-rendering would reset the lists' scroll position.
        const summary = el('p');
        const importButton = button('', () => void runImport(plan), 'primary');
        const updateSummary = () => {
          const chosenSeries = series.filter((x) => included(x.tconst, x.tried));
          const done = chosenSeries.filter((x) => finished.has(x.tconst)).length;
          const filmCount = films.filter((f) => included(f.tconst)).length;
          const total = filmCount + chosenSeries.length;
          summary.textContent = t('historyRecognised', [
            String(total),
            String(filmCount + done),
            String(chosenSeries.length - done),
          ]);
          importButton.textContent = t('historyImport', [String(total)]);
          importButton.disabled = total === 0;
        };
        panel.append(summary);

        const checkbox = (checked: boolean, onChange: (checked: boolean) => void) => {
          const box = el('input');
          box.type = 'checkbox';
          box.checked = checked;
          box.addEventListener('change', () => {
            onChange(box.checked);
            updateSummary();
          });
          return box;
        };
        /** A row: the "import this" box with the title and, behind it, what to say about it. */
        const titleRow = (
          item: { tconst: string; title: string; year: number },
          tried: boolean,
          notes: string[],
          onInclude?: (on: boolean) => void,
        ) => {
          const label = el('label', '', 'title');
          const box = checkbox(included(item.tconst, tried), (on) => {
            chosen.set(item.tconst, on);
            onInclude?.(on);
          });
          box.dataset.tconst = item.tconst;
          const text = el('span', '', 'name');
          text.append(doc.createTextNode(item.title));
          if (item.year) text.append(el('span', ` (${item.year})`, 'year'));
          if (leftOut.has(item.tconst)) notes = [...notes, t('historyLeftOut')];
          if (notes.length) text.append(el('span', notes.join(' · '), 'note'));
          label.append(box, text);
          const row = el('div', '', 'row');
          row.append(label);
          return row;
        };

        if (series.length) {
          const finishedBoxes: HTMLInputElement[] = [];
          const head = el('div', '', 'list-head');
          const allTicked = () => series.every((x) => finished.has(x.tconst));
          const toggleAll = button('', () => {
            const tick = !allTicked();
            for (const x of series) {
              if (tick) finished.add(x.tconst);
              else finished.delete(x.tconst);
            }
            for (const b of finishedBoxes) b.checked = tick;
            sync();
          });
          const sync = () => {
            toggleAll.textContent = t(allTicked() ? 'historyUntickAll' : 'historyTickAll');
            updateSummary();
          };
          head.append(el('p', t('historySeriesHeading'), 'muted'), toggleAll);
          panel.append(head);

          const list = el('div', '', 'list series');
          for (const x of series) {
            const done = checkbox(finished.has(x.tconst), (on) => {
              if (on) finished.add(x.tconst);
              else finished.delete(x.tconst);
              sync();
            });
            done.dataset.finished = x.tconst;
            done.disabled = !included(x.tconst, x.tried);
            finishedBoxes.push(done);
            const notes = [seriesNote(x), ...(x.tried ? [t('historyOneEpisode')] : [])];
            const row = titleRow(x, x.tried, notes, (on) => (done.disabled = !on));
            const label = el('label', '', 'finished');
            label.append(done, doc.createTextNode(t('historyFinished')));
            row.append(label);
            list.append(row);
          }
          panel.append(list);
          if (series.every((x) => !x.seasonsTotal)) {
            panel.append(el('p', t('historyNoSeasons'), 'muted'));
          }
          sync();
        }

        if (films.length) {
          panel.append(el('p', t('historyFilmsHeading'), 'muted'));
          const list = el('div', '', 'list films');
          for (const f of films) list.append(titleRow(f, false, []));
          panel.append(list);
        }
        updateSummary();

        // By title, not by entry: a skipped series counts once, not once per season.
        const names = (list: HistoryEntry[]) => [...new Set(list.map((e) => e.title))];
        const uncertain = names(plan.uncertain);
        const notFound = names(plan.notFound);
        const skipped = [...uncertain, ...notFound];
        if (skipped.length) {
          panel.append(
            el(
              'p',
              t('historySkipped', [String(uncertain.length), String(notFound.length)]),
              'muted',
            ),
          );
          const details = el('details');
          details.append(el('summary', t('historyShowSkipped')));
          const list = el('ul');
          for (const name of skipped) list.append(el('li', name));
          details.append(list);
          panel.append(details);
        }
        if (plan.matched.length) actions.append(importButton);
        break;
      }
      case 'done':
        panel.append(el('p', t('historyDone', [String(state.changed)])));
        panel.append(el('p', t('historyDoneNote'), 'muted'));
        break;
      case 'noData':
        panel.append(el('p', t('historyNoData')));
        break;
      case 'failed':
        panel.append(el('p', t('historyFailed', [state.message])));
        actions.append(button(t('historyCheck'), () => void check()));
        break;
    }
    if (actions.childElementCount) panel.append(actions);
    shadow.append(panel);
  }

  mergeEntries(entries, source.read(doc));
  render();
  observer.observe(doc.body, { childList: true, subtree: true });
  return { refresh: render, stop };
}
