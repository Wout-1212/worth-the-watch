import { describe, expect, it } from 'vitest';
import {
  HOOK_MESSAGE,
  parseHistoryJson,
  primeHistory,
  readEmbeddedHistory,
  validEntries,
} from '@/content/adapters/prime-history';

/**
 * SYNTHETIC data in the shape described by the public-domain Prime history
 * exporter (see src/content/adapters/prime-history.ts). Replace with a cleaned
 * snapshot of the real page (tests/fixtures/prime/watch-history-page.html)
 * once one is saved: until then this only proves the parser matches that shape.
 */
const DAY1 = Date.UTC(2026, 10, 20, 20, 0);
const DAY2 = Date.UTC(2026, 10, 1, 20, 0);
const pageData = {
  props: {
    widgets: [
      { widgetType: 'header', content: {} },
      {
        widgetType: 'watch-history',
        content: {
          content: {
            titles: [
              {
                date: 'November 20, 2026',
                titles: [
                  {
                    title: { text: 'Good Will Hunting', href: '/detail/0GZ1Y1DQ5X5V2K/ref=atv_wh' },
                    gti: 'amzn1.dv.gti.aaa',
                    time: DAY1,
                  },
                  {
                    title: {
                      text: 'Reacher - Season 2',
                      href: '/detail/0KQ8YSS5T6HD9Z/ref=atv_wh',
                    },
                    gti: 'amzn1.dv.gti.bbb',
                    children: [
                      { title: { text: 'Episode 1' }, gti: 'e1', time: DAY1 },
                      { title: { text: 'Episode 2' }, gti: 'e2', time: DAY1 + 3_600_000 },
                    ],
                  },
                ],
              },
              {
                date: 'November 1, 2026',
                titles: [
                  {
                    title: { text: 'Tom &amp; Jerry', href: '/detail/0ABCDEFGHIJ123/ref=atv_wh' },
                    gti: 'amzn1.dv.gti.ccc',
                    time: DAY2,
                  },
                  {
                    title: {
                      text: 'Reacher - Season 2',
                      href: '/detail/0KQ8YSS5T6HD9Z/ref=atv_wh',
                    },
                    gti: 'amzn1.dv.gti.bbb',
                    children: [{ title: { text: 'Episode 0' }, gti: 'e0', time: DAY2 }],
                  },
                ],
              },
            ],
          },
        },
      },
    ],
  },
};

describe('parseHistoryJson', () => {
  const entries = parseHistoryJson(pageData);

  it('reads one entry per title, with the Prime id the tiles use', () => {
    expect(entries.map((e) => [e.key, e.rawTitle, e.type])).toEqual([
      ['0GZ1Y1DQ5X5V2K', 'Good Will Hunting', 'movie'],
      ['0KQ8YSS5T6HD9Z', 'Reacher - Season 2', 'series'],
      ['0ABCDEFGHIJ123', 'Tom & Jerry', 'movie'],
    ]);
    expect(entries[0]).toMatchObject({ serviceId: '0GZ1Y1DQ5X5V2K', watchedAt: DAY1 });
  });

  it('cleans the title like on the tiles, and folds a series over several days', () => {
    const reacher = entries[1]!;
    expect(reacher.title).toBe('Reacher');
    expect(reacher.episodeIds).toEqual(['e1', 'e2', 'e0']);
    expect(reacher.season).toBe(2);
    expect(reacher.watchedAt).toBe(DAY2); // earliest
  });

  it('ignores JSON without a watch-history widget', () => {
    expect(parseHistoryJson({ widgets: [{ widgetType: 'carousel' }] })).toEqual([]);
    expect(parseHistoryJson(null)).toEqual([]);
  });

  it('reads the data embedded in the page', () => {
    const doc = document.implementation.createHTMLDocument();
    const script = doc.createElement('script');
    script.type = 'text/template';
    script.textContent = JSON.stringify(pageData);
    doc.body.append(script);
    expect(readEmbeddedHistory(doc)).toHaveLength(3);
  });
});

describe('validEntries (messages from the page hook)', () => {
  it('accepts well-formed entries from the hook only', () => {
    const entries = parseHistoryJson(pageData);
    expect(validEntries({ source: HOOK_MESSAGE, entries })).toHaveLength(3);
    expect(validEntries({ source: 'something-else', entries })).toEqual([]);
    expect(
      validEntries({ source: HOOK_MESSAGE, entries: [{ key: 1 }, { ...entries[0], type: 'x' }] }),
    ).toEqual([]);
  });
});

describe('primeHistory.matches', () => {
  it('recognises the watch-history page only', () => {
    const m = (u: string) => primeHistory.matches(new URL(u));
    expect(m('https://www.primevideo.com/settings/watch-history')).toBe(true);
    expect(m('https://www.primevideo.com/region/eu/settings/watch-history/ref=x')).toBe(true);
    expect(m('https://www.primevideo.com/storefront')).toBe(false);
  });
});
