import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  createDisneyCatalog,
  DATA_MESSAGE,
  kindOf,
  parseExplore,
  validTitles,
} from '@/content/adapters/disney-data';

/** Cleaned sample of Disney+'s own responses (scripts/clean-disney-api.mjs). */
const sample = JSON.parse(readFileSync('tests/fixtures/disney/explore-sample.json', 'utf8')) as {
  responses: { path: string; body: unknown }[];
};
const all = sample.responses.flatMap((r) => parseExplore(r.body));
const byId = new Map(all.map((t) => [t.id, t]));

const b64 = (s: string) => Buffer.from(s).toString('base64');

describe('kindOf (type hidden in infoBlock)', () => {
  it('decodes the type', () => {
    expect(kindOf(b64('…urn:ds:cmp:eva:movie/46bee9e1-869a-4a04-a145-de2c28552866…'))).toBe(
      'movie',
    );
    expect(kindOf(b64('urn:ds:cmp:eva:series/x/'))).toBe('series');
    expect(kindOf('not base64 !!')).toBeNull();
    expect(kindOf(undefined)).toBeNull();
  });
});

describe('parseExplore on the recorded Disney+ data', () => {
  it('finds films and series with their title, type and year', () => {
    expect(all.filter((t) => t.type === 'movie').length).toBeGreaterThan(100);
    expect(all.filter((t) => t.type === 'series').length).toBeGreaterThan(50);
    // The card ids from the saved category page are the same ids.
    expect(byId.get('46bee9e1-869a-4a04-a145-de2c28552866')).toEqual({
      id: '46bee9e1-869a-4a04-a145-de2c28552866',
      type: 'movie',
      title: 'Vaiana',
      year: 2026,
    });
  });

  it('reports an episode as its series, without the episode year', () => {
    const json = {
      items: [
        {
          id: '11111111-1111-4111-8111-111111111111',
          infoBlock: b64('urn:ds:cmp:eva:episode/11111111-1111-4111-8111-111111111111'),
          visuals: {
            title: 'Family Guy',
            episodeTitle: 'Let the Goodtimes Walk',
            metastringParts: { releaseYearRange: { startYear: '2026' } },
          },
        },
      ],
    };
    expect(parseExplore(json)).toEqual([
      { id: '11111111-1111-4111-8111-111111111111', type: 'series', title: 'Family Guy' },
    ]);
  });

  it("reads a detail page's own subject, and the titles in its rows", () => {
    const page = {
      id: 'entity-22222222-2222-4222-8222-222222222222',
      infoBlock: b64('urn:ds:cmp:eva:series/22222222-2222-4222-8222-222222222222'),
      visuals: { title: 'Andor' },
      containers: [
        {
          id: '44444444-4444-4444-8444-444444444444',
          infoBlock: b64('urn:ds:cmp:set:shelf/44444444'), // a row: no title kind
          visuals: { name: 'More like this' },
          items: [
            {
              id: '33333333-3333-4333-8333-333333333333',
              infoBlock: b64('urn:ds:cmp:eva:movie/33333333-3333-4333-8333-333333333333'),
              visuals: { title: 'Rogue One' },
            },
          ],
        },
      ],
    };
    expect(parseExplore(page)).toEqual([
      { id: '22222222-2222-4222-8222-222222222222', type: 'series', title: 'Andor' },
      { id: '33333333-3333-4333-8333-333333333333', type: 'movie', title: 'Rogue One' },
    ]);
  });

  it('finds the subjects of the recorded film and series pages', () => {
    expect(byId.get('f1c31566-ec05-4d30-b23f-3177442233f4')?.type).toBe('series');
    expect(byId.get('e4cd7619-7c84-4b4d-acf0-f53ca1b442a3')?.type).toBe('movie');
  });
});

describe('messages from the page', () => {
  const ok = {
    id: '33333333-3333-4333-8333-333333333333',
    type: 'movie',
    title: 'Elf',
    year: 2003,
  };

  it('accepts well-formed titles from the Disney+ page script only', () => {
    expect(validTitles({ source: DATA_MESSAGE, titles: [ok] })).toEqual([ok]);
    expect(validTitles({ source: 'other', titles: [ok] })).toEqual([]);
    expect(
      validTitles({
        source: DATA_MESSAGE,
        titles: [
          { ...ok, id: 'nope' },
          { ...ok, type: 'podcast' },
          { ...ok, year: 99999 },
        ],
      }),
    ).toEqual([]);
  });
});

describe('createDisneyCatalog', () => {
  it('counts only new or changed titles', () => {
    const catalog = createDisneyCatalog();
    const elf = {
      id: '33333333-3333-4333-8333-333333333333',
      type: 'movie' as const,
      title: 'Elf',
    };
    expect(catalog.add([elf])).toBe(1);
    expect(catalog.add([elf])).toBe(0);
    expect(catalog.add([{ ...elf, year: 2003 }])).toBe(1);
    expect(catalog.get(elf.id)?.year).toBe(2003);
  });
});
