import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HistoryEntry, HistorySource } from '@/content/adapters/types';
import {
  importChanges,
  mergeEntries,
  planImport,
  seriesOf,
  toQuery,
  type ImportPlan,
  startHistoryImport,
  type HistoryImport,
} from '@/content/history-import';
import type { AutoStatusChange, TileLookup, TileQuery } from '@/shared/lookup-types';

const entry = (key: string, type: 'movie' | 'series', watchedAt?: number): HistoryEntry => ({
  key,
  rawTitle: key,
  title: key,
  altTitles: [],
  type,
  episodeIds: type === 'series' ? [`${key}-e1`, `${key}-e2`] : [],
  serviceId: `ID${key}`,
  ...(watchedAt && { watchedAt }),
});

const match = (tconst: string) => ({
  tconst,
  rating: 8,
  votes: 1000,
  title: tconst,
  year: 2000,
  kind: 'movie' as const,
  runtime: 100,
  genres: [],
  endYear: 0,
  seasons: [] as number[],
});

const rated = (key: string, tconst: string): TileLookup => ({
  key,
  state: 'rated',
  match: match(tconst),
  confidence: 0.9,
  reason: '',
  candidates: 1,
});

describe('planImport + importChanges', () => {
  const entries = [
    entry('film', 'movie', 100),
    entry('show', 'series', 200),
    entry('guess', 'movie'),
    entry('unknown', 'movie'),
  ];
  const answers: TileLookup[] = [
    rated('film', 'tt1'),
    rated('show', 'tt2'),
    { ...rated('guess', 'tt3'), state: 'uncertain' } as TileLookup,
    { key: 'unknown', state: 'none' },
  ];

  it('imports only confident matches and lists the rest as skipped', () => {
    const plan = planImport(entries, answers);
    expect(plan.matched.map((m) => m.tconst)).toEqual(['tt1', 'tt2']);
    expect(plan.uncertain.map((e) => e.key)).toEqual(['guess']);
    expect(plan.notFound.map((e) => e.key)).toEqual(['unknown']);
    expect(plan.noData).toBe(false);
  });

  it('marks films Watched and series Watching, or Watched when ticked as finished', () => {
    const plan = planImport(entries, answers);
    const statuses = (finished: string[]) =>
      importChanges(plan, 'prime', new Set(finished)).map((c) => [c.tconst, c.status]);
    expect(statuses([])).toEqual([
      ['tt1', 'watched'],
      ['tt2', 'watching'],
    ]);
    expect(statuses(['tt2'])).toEqual([
      ['tt1', 'watched'],
      ['tt2', 'watched'],
    ]);
    expect(importChanges(plan, 'prime', new Set())[0]).toMatchObject({
      source: 'history',
      service: 'prime',
      serviceId: 'IDfilm',
      watchedAt: 100,
    });
  });

  it('writes one change when two entries match the same title (two seasons)', () => {
    const plan = planImport(
      [entry('s1', 'series', 300), entry('s2', 'series', 200)],
      [rated('s1', 'tt9'), rated('s2', 'tt9')],
    );
    const changes = importChanges(plan, 'prime', new Set());
    expect(changes).toHaveLength(1);
    expect(seriesOf(plan)).toHaveLength(1); // one checkbox for both seasons
    expect(changes[0]!.watchedAt).toBe(200);
  });

  it('gives no status on a shortened name, unless you fixed the match yourself', () => {
    const loose: HistoryEntry = { ...entry('a', 'movie'), looseName: true };
    expect(planImport([loose], [rated('a', 'tt1')]).uncertain).toEqual([loose]);
    const fixed = { ...rated('a', 'tt1'), fixed: true } as TileLookup;
    expect(planImport([loose], [fixed]).matched).toHaveLength(1);
  });

  it('notices when the IMDb data is missing', () => {
    expect(planImport([entry('a', 'movie')], [{ key: 'a', state: 'noData' }]).noData).toBe(true);
  });
});

describe('toQuery', () => {
  it("asks with the service, so the user's match fixes apply to the import too", () => {
    expect(toQuery(entry('film', 'movie'), 'prime')).toMatchObject({
      key: 'film',
      service: 'prime',
      type: 'movie',
    });
  });
});

describe('mergeEntries', () => {
  it('adds new titles and keeps the earliest date of known ones', () => {
    const map = new Map<string, HistoryEntry>();
    expect(mergeEntries(map, [entry('a', 'movie', 500)])).toBe(1);
    expect(mergeEntries(map, [entry('a', 'movie', 300), entry('b', 'movie')])).toBe(1);
    expect(map.get('a')!.watchedAt).toBe(300);
  });
});

describe('startHistoryImport (panel)', () => {
  let panel: HistoryImport | undefined;
  afterEach(() => {
    panel?.stop();
    document.body.replaceChildren();
  });

  const source = (entries: HistoryEntry[]): HistorySource => ({
    matches: () => true,
    read: () => entries,
    hasMore: () => false,
    loadMore: () => {},
  });
  const t = (key: string, subs: string[] = []) => `${key}(${subs.join(',')})`;
  const root = () => document.querySelector('.wtw-panel-host')!.shadowRoot!;
  const text = () => root().querySelector('.panel')!.textContent;
  const click = (label: string) =>
    [...root().querySelectorAll('button')].find((b) => b.textContent?.startsWith(label))!.click();
  const flush = () => new Promise((r) => setTimeout(r, 0));

  it('leaves out series with one episode, and remembers what you untick', async () => {
    const entries = [
      entry('film', 'movie'),
      { ...entry('tried', 'series'), season: 1, episodeIds: ['pilot'] },
    ];
    let stored: string[] = [];
    const save = vi.fn(async (changes: AutoStatusChange[]) => changes.length);
    const start = () =>
      startHistoryImport({
        doc: document,
        source: source(entries),
        service: 'netflix',
        lookup: async (qs) => qs.map((q) => rated(q.key, `tt-${q.key}`)),
        save,
        t,
        injectHook: false,
        loadLeftOut: async () => stored,
        saveLeftOut: async (ids) => void (stored = ids),
      });
    const box = (id: string) =>
      root().querySelector<HTMLInputElement>(`input[data-tconst="${id}"]`)!;

    panel = start();
    click('historyCheck');
    await flush();
    expect(box('tt-film').checked).toBe(true);
    expect(box('tt-tried').checked).toBe(false);

    // Tick the series after all, untick the film.
    box('tt-tried').click();
    box('tt-film').click();
    click('historyImport');
    await flush();
    expect(save).toHaveBeenCalledWith([expect.objectContaining({ tconst: 'tt-tried' })]);
    expect(stored).toEqual(['tt-film']);

    panel.stop();
    panel = start();
    click('historyCheck');
    await flush();
    expect(box('tt-film').checked).toBe(false);
  });

  it('finds a list the site draws after the panel opened', async () => {
    const entries: HistoryEntry[] = [];
    let more = false;
    panel = startHistoryImport({
      doc: document,
      source: { ...source(entries), hasMore: () => more },
      service: 'netflix',
      lookup: async () => [],
      save: async () => 0,
      t,
      injectHook: false,
    });
    expect(text()).toContain('historyNothing()');

    entries.push(entry('film', 'movie'));
    more = true;
    document.body.append(document.createElement('ul'));
    await vi.waitFor(() => expect(text()).toContain('historyFound(1)'));
    expect(text()).toContain('historyLoadAll()');
  });

  it('checks matches, shows the plan and imports only after a click', async () => {
    const lookup = vi.fn(async (qs: TileQuery[]) =>
      qs.map((q) =>
        q.key === 'film' ? rated('film', 'tt1') : { key: q.key, state: 'none' as const },
      ),
    );
    const save = vi.fn(async (changes: AutoStatusChange[]) => changes.length);
    panel = startHistoryImport({
      doc: document,
      source: source([entry('film', 'movie'), entry('nope', 'movie')]),
      service: 'prime',
      lookup,
      save,
      t,
      injectHook: false,
    });
    expect(text()).toContain('historyFound(2)');

    click('historyCheck');
    await flush();
    expect(text()).toContain('historyRecognised(1,1,0)');
    expect(text()).toContain('historySkipped(0,1)');
    expect(save).not.toHaveBeenCalled();

    click('historyImport');
    await flush();
    expect(save).toHaveBeenCalledWith([
      expect.objectContaining({ tconst: 'tt1', status: 'watched' }),
    ]);
    expect(text()).toContain('historyDone(1)');
  });

  it('lets the user tick finished series one by one, or all at once', async () => {
    const save = vi.fn(async (changes: AutoStatusChange[]) => changes.length);
    panel = startHistoryImport({
      doc: document,
      source: source([entry('a', 'series'), entry('b', 'series'), entry('film', 'movie')]),
      service: 'prime',
      lookup: async (qs) => qs.map((q) => rated(q.key, `tt-${q.key}`)),
      save,
      t,
      injectHook: false,
    });
    click('historyCheck');
    await flush();
    expect(text()).toContain('historyRecognised(3,1,2)');

    const box = root().querySelector<HTMLInputElement>('input[data-finished="tt-a"]')!;
    box.click();
    expect(text()).toContain('historyRecognised(3,2,1)');

    click('historyTickAll');
    expect(text()).toContain('historyRecognised(3,3,0)');
    click('historyUntickAll');
    box.click();

    click('historyImport');
    await flush();
    const statuses = Object.fromEntries(save.mock.calls[0]![0].map((c) => [c.tconst, c.status]));
    expect(statuses).toEqual({ 'tt-a': 'watched', 'tt-b': 'watching', 'tt-film': 'watched' });
  });

  it('asks for the IMDb data when it is missing', async () => {
    panel = startHistoryImport({
      doc: document,
      source: source([entry('film', 'movie')]),
      service: 'prime',
      lookup: async (qs) => qs.map((q) => ({ key: q.key, state: 'noData' as const })),
      save: async () => 0,
      t,
      injectHook: false,
    });
    click('historyCheck');
    await flush();
    expect(text()).toContain('historyNoData');
  });

  it('picks up history the page loads later (hook messages)', async () => {
    const src: HistorySource = {
      ...source([]),
      hookMessage: (data) => (data as { entries: HistoryEntry[] }).entries ?? [],
    };
    panel = startHistoryImport({
      doc: document,
      source: src,
      service: 'prime',
      lookup: async () => [],
      save: async () => 0,
      t,
      injectHook: false,
    });
    expect(text()).toContain('historyNothing');
    window.dispatchEvent(
      new MessageEvent('message', { data: { entries: [entry('late', 'movie')] }, source: window }),
    );
    expect(text()).toContain('historyFound(1)');
  });

  describe('streaming profile', () => {
    type Who = {
      state: 'own' | 'other' | 'unclaimed' | 'unknown';
      current: string | null;
      own: string | null;
    };
    const start = (
      who: { value: Who },
      save = vi.fn(async (c: AutoStatusChange[]) => c.length),
    ) => {
      const claimProfile = vi.fn(async () => {
        who.value = { ...who.value, state: 'own', own: who.value.current };
      });
      panel = startHistoryImport({
        doc: document,
        source: source([entry('film', 'movie')]),
        service: 'prime',
        lookup: async (qs) => qs.map((q) => rated(q.key, 'tt1')),
        save,
        t,
        injectHook: false,
        profile: () => who.value,
        claimProfile,
      });
      return { save, claimProfile };
    };

    it('always shows whose history this is', () => {
      start({ value: { state: 'own', current: 'Alex', own: 'Alex' } });
      expect(text()).toContain('historyProfile(Alex)');
    });

    it("never imports from someone else's profile, but lets you claim it", async () => {
      const who = { value: { state: 'other', current: 'Partner', own: 'Alex' } as Who };
      const { claimProfile } = start(who);
      expect(text()).toContain('historyOtherProfile(Partner,Alex)');
      expect(text()).not.toContain('historyCheck');

      click('historyThisIsMine');
      await flush();
      expect(claimProfile).toHaveBeenCalled();
      expect(text()).toContain('historyCheck');
    });

    it('refuses to import when the profile changed after checking (another tab)', async () => {
      const who = { value: { state: 'own', current: 'Alex', own: 'Alex' } as Who };
      const { save } = start(who);
      click('historyCheck');
      await flush();
      who.value = { state: 'other', current: 'Partner', own: 'Alex' };
      click('historyImport');
      await flush();
      expect(save).not.toHaveBeenCalled();
      expect(text()).toContain('historyOtherProfile(Partner,Alex)');
    });

    it('claims an unclaimed profile on import, and tags each status with it', async () => {
      const who = { value: { state: 'unclaimed', current: 'Alex', own: null } as Who };
      const { save, claimProfile } = start(who);
      click('historyCheck');
      await flush();
      click('historyImport');
      await flush();
      expect(claimProfile).toHaveBeenCalled();
      expect(save.mock.calls[0]![0][0]).toMatchObject({ tconst: 'tt1', streamingProfile: 'Alex' });
    });
  });

  it('closes with the × button', () => {
    panel = startHistoryImport({
      doc: document,
      source: source([]),
      service: 'prime',
      lookup: async () => [],
      save: async () => 0,
      t,
      injectHook: false,
    });
    click('×');
    expect(document.querySelector('.wtw-panel-host')).toBeNull();
  });
});

describe('seriesOf: has a series been watched completely?', () => {
  /** One history entry per season, with n episodes watched. */
  const season = (show: string, n: number, episodes: number): HistoryEntry => ({
    key: `${show}-s${n}`,
    rawTitle: `${show} - Season ${n}`,
    title: show,
    altTitles: [],
    type: 'series',
    season: n,
    episodeIds: Array.from({ length: episodes }, (_, i) => `${show}-s${n}e${i + 1}`),
  });
  const plan = (
    show: string,
    entries: HistoryEntry[],
    endYear: number,
    seasons: number[],
  ): ImportPlan => ({
    matched: entries.map((entry) => ({
      entry,
      tconst: `tt-${show}`,
      title: show,
      year: 2008,
      endYear,
      seasons,
    })),
    uncertain: [],
    notFound: [],
    noData: false,
  });

  it('is done when the series ended and every season was seen', () => {
    const [s] = seriesOf(
      plan('Breaking Bad', [season('BB', 1, 7), season('BB', 2, 13)], 2013, [7, 13]),
    );
    expect(s).toMatchObject({ endYear: 2013, seasonsTotal: 2, seasonsSeen: 2, done: true });
  });

  it('is not done while the series is still running, even if you saw everything', () => {
    const [s] = seriesOf(plan('Reacher', [season('R', 1, 8), season('R', 2, 8)], 0, [8, 8]));
    expect(s).toMatchObject({ seasonsSeen: 2, done: false });
  });

  it('records the latest season you saw all of', () => {
    const running = plan('Reacher', [season('R', 1, 8), season('R', 2, 3)], 0, [8, 8]);
    expect(seriesOf(running)[0]!.seenThrough).toBe(1);
    expect(importChanges(running, 'prime', new Set())[0]!.seenThrough).toBe(1);
    const started = plan('Reacher', [season('R', 1, 2)], 0, [8]);
    expect(importChanges(started, 'prime', new Set())[0]).not.toHaveProperty('seenThrough');
  });

  it('is not done when a season is missing or mostly unwatched', () => {
    const missing = seriesOf(plan('Office', [season('O', 1, 6)], 2013, [6, 22]))[0]!;
    expect(missing).toMatchObject({ seasonsTotal: 2, seasonsSeen: 1, done: false });
    const half = seriesOf(plan('Office', [season('O', 1, 3)], 2013, [6]))[0]!;
    expect(half.done).toBe(false);
  });

  it('allows a few episodes difference between the service and IMDb (80%)', () => {
    const [s] = seriesOf(plan('Show', [season('S', 1, 9)], 2010, [10]));
    expect(s!.done).toBe(true);
  });

  it('counts the same episode once, even when it arrives twice', () => {
    const twice = [season('S', 1, 5), { ...season('S', 1, 5), key: 'again' }];
    const [s] = seriesOf(plan('Show', twice, 2010, [10]));
    expect(s!.done).toBe(false);
  });

  it('reads a title without a season marker as season 1 of a one-season show', () => {
    const noMarker: HistoryEntry = { ...season('F', 1, 6) };
    delete noMarker.season;
    expect(seriesOf(plan('Fleabag', [noMarker], 2019, [6]))[0]!.done).toBe(true);
    expect(seriesOf(plan('Fleabag', [noMarker], 2019, [6, 6]))[0]!.seasonsSeen).toBe(0);
  });

  it('never suggests anything without season data (older IMDb data)', () => {
    const [s] = seriesOf(plan('Show', [season('S', 1, 10)], 2010, []));
    expect(s).toMatchObject({ seasonsTotal: 0, done: false });
  });
});

describe('startHistoryImport: finished series', () => {
  let panel: HistoryImport | undefined;
  afterEach(() => {
    panel?.stop();
    document.body.replaceChildren();
  });

  it('pre-ticks ended series you saw completely, and you can untick them', async () => {
    const ended = { ...match('tt-done'), endYear: 2013, seasons: [2] };
    const running = { ...match('tt-run'), endYear: 0, seasons: [2] };
    const answers: Record<string, TileLookup> = {
      done: { ...rated('done', 'tt-done'), match: ended } as TileLookup,
      run: { ...rated('run', 'tt-run'), match: running } as TileLookup,
    };
    const save = vi.fn(async (changes: AutoStatusChange[]) => changes.length);
    const entries = [
      { ...entry('done', 'series'), season: 1 },
      { ...entry('run', 'series'), season: 1 },
    ];
    panel = startHistoryImport({
      doc: document,
      source: {
        matches: () => true,
        read: () => entries,
        hasMore: () => false,
        loadMore: () => {},
      },
      service: 'prime',
      lookup: async (qs) => qs.map((q) => answers[q.key]!),
      save,
      t: (key, subs = []) => `${key}(${subs.join(',')})`,
      injectHook: false,
    });
    const root = () => document.querySelector('.wtw-panel-host')!.shadowRoot!;
    const box = (tconst: string) =>
      root().querySelector<HTMLInputElement>(`input[data-finished="${tconst}"]`)!;
    const click = (label: string) =>
      [...root().querySelectorAll('button')].find((b) => b.textContent?.startsWith(label))!.click();
    const flush = () => new Promise((r) => setTimeout(r, 0));

    click('historyCheck');
    await flush();
    expect(box('tt-done').checked).toBe(true);
    expect(box('tt-run').checked).toBe(false);
    const text = root().querySelector('.series')!.textContent;
    expect(text).toContain('historyEnded(2013) · historyWholeSeason()');
    expect(text).toContain('historyRunning() · historyWholeSeason()');

    // The user knows better (say a new season is announced): untick, import.
    box('tt-done').click();
    click('historyImport');
    await flush();
    const statuses = Object.fromEntries(save.mock.calls[0]![0].map((c) => [c.tconst, c.status]));
    expect(statuses).toEqual({ 'tt-done': 'watching', 'tt-run': 'watching' });
  });
});
