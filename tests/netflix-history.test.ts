import { describe, expect, it } from 'vitest';
import {
  dateOrder,
  entriesFromRows,
  netflixHistory,
  parseNetflixDate,
  parseNetflixRow,
  readViewingActivity,
} from '@/content/adapters/netflix-history';

const doc = (html: string) => new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');

const row = (id: string, date: string, text: string) =>
  `<div data-uia="viewing-activity-page+list-item"><span>${date}</span><a data-uia="viewing-activity-page+list-item+description+title-link" href="https://www.netflix.com/title/${id}">${text}</a></div>`;

describe('parseNetflixRow', () => {
  it('does not read a chapter number as a season', () => {
    expect(parseNetflixRow('Stranger Things: Hoofdstuk 8: "The Upside Down"')).toEqual({
      title: 'Stranger Things',
      type: 'series',
      episode: 'The Upside Down',
    });
  });

  it('reads show, season and episode', () => {
    expect(parseNetflixRow('Narcos: Seizoen 1: "La Catedral"')).toEqual({
      title: 'Narcos',
      type: 'series',
      season: 1,
      episode: 'La Catedral',
    });
  });

  it('keeps colons that belong to the show name', () => {
    expect(parseNetflixRow('Star Wars: Andor: Season 2: "Dies Irae"')).toMatchObject({
      title: 'Star Wars: Andor',
      season: 2,
    });
  });

  it('treats a limited series as season 1 and a missing marker as unknown', () => {
    expect(parseNetflixRow('Adolescence: Miniserie: "Aflevering 1"')).toMatchObject({ season: 1 });
    const none = parseNetflixRow('Trinity: "De boot gaat voor alles"')!;
    expect(none).toMatchObject({ title: 'Trinity', type: 'series' });
    expect(none.season).toBeUndefined();
  });

  it('reads a row without an episode as a film, colons included', () => {
    expect(parseNetflixRow('Spider-Man: Brand New Day')).toEqual({
      title: 'Spider-Man: Brand New Day',
      type: 'movie',
    });
    expect(parseNetflixRow('   ')).toBeNull();
  });
});

describe('dates', () => {
  it('infers the order from a part over 12, defaulting to day first', () => {
    expect(dateOrder(['5/12/26', '25/10/25'])).toBe('dmy');
    expect(dateOrder(['12/25/25'])).toBe('mdy');
    expect(dateOrder(['5/12/26'])).toBe('dmy');
  });

  it('parses both orders and rejects nonsense', () => {
    const d = new Date(parseNetflixDate('5/12/26', 'dmy')!);
    expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2026, 11, 5]);
    const m = new Date(parseNetflixDate('5/12/26', 'mdy')!);
    expect([m.getMonth(), m.getDate()]).toEqual([4, 12]);
    expect(parseNetflixDate('soon', 'dmy')).toBeUndefined();
    expect(parseNetflixDate('40/1/26', 'dmy')).toBeUndefined();
  });
});

describe('Netflix viewing activity page', () => {
  const page = doc(
    // Every episode links to its own id, as on the real page.
    row('11', '5/12/26', 'Narcos: Seizoen 1: "La Catedral"') +
      row('12', '3/12/26', 'Narcos: Seizoen 1: "Explosivos"') +
      row('12', '3/12/26', 'Narcos: Seizoen 1: "Explosivos"') +
      row('13', '1/12/26', 'Narcos: Seizoen 2: "Free at Last"') +
      row('2', '2/12/26', 'Superman'),
  );

  it('folds episodes into one entry per season and keeps films apart', () => {
    const entries = readViewingActivity(page);
    expect(entries.map((e) => e.key)).toEqual(['narcos:s1', 'narcos:s2', '2']);
    const s1 = entries[0]!;
    expect(s1).toMatchObject({ type: 'series', season: 1, title: 'Narcos' });
    expect(s1.serviceId).toBeUndefined(); // an episode id says nothing about the show
    expect(entries[2]!.serviceId).toBe('2'); // a film's id does
    expect(s1.episodeIds.sort()).toEqual(['Explosivos', 'La Catedral']); // the repeat counts once
    expect(new Date(s1.watchedAt!).getDate()).toBe(3); // earliest day
    expect(entries[2]).toMatchObject({ type: 'movie', episodeIds: [] });
  });

  it('only matches the viewing activity page, and offers "show more" while it is there', () => {
    expect(netflixHistory.matches(new URL('https://www.netflix.com/viewingactivity'))).toBe(true);
    expect(netflixHistory.matches(new URL('https://www.netflix.com/settings/viewed'))).toBe(true);
    expect(netflixHistory.matches(new URL('https://www.netflix.com/browse'))).toBe(false);
    expect(netflixHistory.hasMore(page)).toBe(false);
    const more = doc('<button data-uia="viewing-activity-page+show-more-btn">More</button>');
    expect(netflixHistory.hasMore(more)).toBe(true);
    let clicked = false;
    more.querySelector('button')!.addEventListener('click', () => (clicked = true));
    netflixHistory.loadMore(more);
    expect(clicked).toBe(true);
  });

  it('counts episodes without a season marker as season 1', () => {
    const entries = entriesFromRows([
      { id: '1', text: 'The Big Bang Theory: "Pilot"' },
      { id: '1', text: 'The Big Bang Theory: Seizoen 1: "The Tangerine Factor"' },
    ]);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ season: 1, episodeIds: ['Pilot', 'The Tangerine Factor'] });
  });

  it('falls back to the title when a row has no id', () => {
    expect(entriesFromRows([{ text: 'Dark' }])[0]!.key).toBe('dark');
  });
});
