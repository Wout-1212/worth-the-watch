import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStatusStore, type StatusStore } from '@/content/statuses';
import type { AutoStatusChange, StatusChange, WatchStatus } from '@/shared/lookup-types';

const settle = () => new Promise((r) => setTimeout(r, 20));

function setup(stored: Record<string, WatchStatus> = {}) {
  const db = { ...stored };
  const fetch = vi.fn(async (tconsts: string[]) =>
    Object.fromEntries(tconsts.filter((t) => db[t]).map((t) => [t, db[t]!])),
  );
  const save = vi.fn(async (c: StatusChange) => {
    if (c.status) db[c.tconst] = c.status;
    else delete db[c.tconst];
  });
  const saveDetected = vi.fn(async (changes: AutoStatusChange[]) => changes.length);
  const onChange = vi.fn();
  const store = createStatusStore({ fetch, save, saveDetected, onChange, batchMs: 5 });
  return { db, fetch, save, saveDetected, onChange, store };
}

describe('createStatusStore', () => {
  let store: StatusStore | undefined;
  afterEach(() => store?.stop());

  it('fetches unknown titles in one batch and asks each once', async () => {
    const s = setup({ tt1: 'watched' });
    store = s.store;
    expect(store.get('tt1')).toBeUndefined();
    store.get('tt2');
    store.get('tt1');
    await settle();

    expect(s.fetch).toHaveBeenCalledTimes(1);
    expect(s.fetch).toHaveBeenCalledWith(['tt1', 'tt2']);
    expect(store.get('tt1')).toBe('watched');
    expect(store.get('tt2')).toBeUndefined();
    expect(s.fetch).toHaveBeenCalledTimes(1);
  });

  it('only reports a change when a status differs', async () => {
    const s = setup();
    store = s.store;
    store.get('tt1');
    await settle();
    expect(s.onChange).not.toHaveBeenCalled();
  });

  it('updates at once on set, then saves', async () => {
    const s = setup();
    store = s.store;
    const change: StatusChange = { tconst: 'tt1', status: 'watching', service: 'prime' };
    const done = store.set(change);
    expect(store.get('tt1')).toBe('watching');
    expect(s.onChange).toHaveBeenCalledTimes(1);
    await done;
    expect(s.save).toHaveBeenCalledWith(change);
  });

  it('puts the old status back when saving fails', async () => {
    const s = setup();
    store = s.store;
    s.save.mockRejectedValueOnce(new Error('extension reloaded'));
    await expect(
      store.set({ tconst: 'tt1', status: 'watched', service: 'prime' }),
    ).rejects.toThrow();
    expect(store.get('tt1')).toBeUndefined();
  });

  it('reports a detected status once per title, in one batch', async () => {
    const s = setup();
    store = s.store;
    const detect = (tconst: string): AutoStatusChange => ({
      tconst,
      status: 'watching',
      source: 'progressBar',
      service: 'prime',
    });
    store.detected(detect('tt1'));
    store.detected(detect('tt2'));
    store.detected(detect('tt1')); // re-render of the same tile
    await settle();
    expect(s.saveDetected).toHaveBeenCalledTimes(1);
    expect(s.saveDetected.mock.calls[0]![0].map((c) => c.tconst)).toEqual(['tt1', 'tt2']);
  });

  it('reports again after a failed save', async () => {
    const s = setup();
    store = s.store;
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    s.saveDetected.mockRejectedValueOnce(new Error('extension reloaded'));
    const change: AutoStatusChange = {
      tconst: 'tt1',
      status: 'watching',
      source: 'progressBar',
      service: 'prime',
    };
    store.detected(change);
    await settle();
    store.detected(change);
    await settle();
    expect(s.saveDetected).toHaveBeenCalledTimes(2);
    warn.mockRestore();
  });

  it('picks up a change made in another tab on refresh', async () => {
    const s = setup();
    store = s.store;
    store.get('tt1');
    await settle();
    s.db.tt1 = 'watched'; // another tab
    await store.refresh();
    expect(store.get('tt1')).toBe('watched');
    expect(s.onChange).toHaveBeenCalledTimes(1);
  });
});

describe('detected statuses within one page', () => {
  it('lets a title move on (Watching, then Watched) but reports each status once', async () => {
    const saveDetected = vi.fn(async (changes: AutoStatusChange[]) => changes.length);
    const store = createStatusStore({
      fetch: async () => ({}),
      save: async () => {},
      saveDetected,
      onChange: () => {},
      batchMs: 5,
    });
    const detect = (status: 'watching' | 'watched'): AutoStatusChange => ({
      tconst: 'tt1',
      status,
      source: 'detailPage',
      service: 'disney',
    });
    store.detected(detect('watching'));
    store.detected(detect('watching'));
    await settle();
    store.detected(detect('watched')); // the last season, after switching seasons
    store.detected(detect('watched'));
    await settle();
    const sent = saveDetected.mock.calls.flatMap(([c]) => c.map((x) => x.status));
    expect(sent).toEqual(['watching', 'watched']);
    store.stop();
  });
});
