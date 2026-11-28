import { describe, expect, it } from 'vitest';
import { parseCardLabel, parseDisneyTitle } from '@/content/adapters/disney-title';

// Real titles from the measurement on the user's Disney+ (docs/ADAPTERS.md).
describe('parseDisneyTitle', () => {
  const p = parseDisneyTitle;

  it('strips trademark signs', () => {
    expect(p('Spider-Man™: Into the Spider-Verse').title).toBe('Spider-Man: Into the Spider-Verse');
  });

  it('matches without studio credits, keeping the full title as an alternative', () => {
    expect(p("Marvel Studios' The Avengers")).toEqual({
      title: 'The Avengers',
      altTitles: ["Marvel Studios' The Avengers"],
    });
    expect(p('Disney Pixar Binnenstebuiten').title).toBe('Binnenstebuiten');
    expect(p("Disney's A Christmas Carol").title).toBe('A Christmas Carol');
  });

  it("offers IMDb's order for Star Wars episodes", () => {
    expect(p('Star Wars: The Force Awakens (Episode VII)')).toEqual({
      title: 'Star Wars: The Force Awakens',
      altTitles: ['Star Wars: Episode VII - The Force Awakens'],
    });
  });

  it('drops tags after the title, and takes a year from them', () => {
    expect(p('Star Wars Rebels (shorts)').title).toBe('Star Wars Rebels');
    expect(p('Treasure Island (Season 1)').title).toBe('Treasure Island');
    expect(p('The Greatest - Season 1').title).toBe('The Greatest');
    expect(p('Your Friendly Neighborhood Spider-Man (Series) (2025)')).toMatchObject({
      title: 'Your Friendly Neighborhood Spider-Man',
      year: 2025,
    });
  });

  it('turns "Royal Tenenbaums, The" around', () => {
    expect(p('Royal Tenenbaums, The').title).toBe('The Royal Tenenbaums');
  });

  it('tries English for Dutch articles and "De Film"', () => {
    expect(p('De Grinch').altTitles).toContain('The Grinch');
    expect(p('De Mandalorian').altTitles).toContain('The Mandalorian');
    expect(p('PAW Patrol: De Film').altTitles).toContain('PAW Patrol: The Movie');
  });

  it('tries the other way of numbering sequels', () => {
    expect(p('Frozen 2').altTitles).toContain('Frozen II');
    expect(p('Ice Age 3: Dawn of the Dinosaurs').altTitles).toContain(
      'Ice Age: Dawn of the Dinosaurs',
    );
  });

  it('joins spelled-out letters', () => {
    expect(p('Z-O-M-B-I-E-S 4: Dawn of the Vampires').altTitles).toContain(
      'ZOMBIES 4: Dawn of the Vampires',
    );
  });

  it('leaves ordinary titles alone', () => {
    expect(p('Vaiana')).toEqual({ title: 'Vaiana', altTitles: [] });
    expect(p('Elf')).toEqual({ title: 'Elf', altTitles: [] });
  });
});

describe('parseCardLabel (fallback when Disney+ data has not arrived)', () => {
  it('reads the title, year and branding from a Dutch label', () => {
    expect(
      parseCardLabel(
        'De Mandalorian Disney+ Original Classificatie 6+ Releasedatum 2026. Genre Actie en avontuur, Comedy. Selecteer voor informatie over deze titel.',
      ),
    ).toEqual({ title: 'De Mandalorian', year: 2026, series: false });
    expect(parseCardLabel('Vaiana Selecteer voor informatie over deze titel.')).toEqual({
      title: 'Vaiana',
      series: false,
    });
    expect(
      parseCardLabel(
        'The Devil Wears Prada 2 Hulu Generic Selecteer voor informatie over deze titel.',
      ).title,
    ).toBe('The Devil Wears Prada 2');
  });

  it('recognises a series in Continue watching', () => {
    expect(
      parseCardLabel('Family Guy Seizoen 24, aflevering 14, Let the Goodtimes Walk Nog 22 minuten'),
    ).toEqual({ title: 'Family Guy', series: true });
  });

  it('reads an English label too', () => {
    expect(
      parseCardLabel(
        'Elf Rating 6+ Release date 2003. Genre Comedy. Select for details on this title.',
      ),
    ).toEqual({ title: 'Elf', year: 2003, series: false });
  });
});
