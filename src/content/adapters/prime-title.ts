/**
 * Prime Video title strings ("Reacher - Season 4", "Altijd Kerst (Forever Christmas)")
 * split into the title to match plus hints. Shared by the tile adapter and the
 * watch-history reader.
 */

export interface ParsedTitle {
  title: string;
  altTitles: string[];
  season?: number;
  year?: number;
}

// "series" is the British word for a season: "Top Gear: Series 21".
const SEASON_WORDS = 'season|series|seizoen|saison|staffel|temporada|stagione';
const ORDINALS: Record<string, number> = {
  first: 1,
  second: 2,
  third: 3,
  fourth: 4,
  fifth: 5,
  sixth: 6,
  seventh: 7,
  eighth: 8,
  ninth: 9,
  tenth: 10,
};

/** An optional "Part 1" after a season: "The Stinky & Dirty Show - Season 2 Part 1". */
const PART = String.raw`(?:\s*[-–,:]?\s*(?:part|deel|volume|vol\.?)\s*\d+)?`;

/** Season markers at the end of a title, tried in order. Each captures the number. */
const SEASON_SUFFIXES: RegExp[] = [
  // "Reacher - Season 4", "Suits Season 1", "De IRT Affaire - Seizoen 1", "Magnum P.I. ('18), Season 3"
  new RegExp(String.raw`\s*[-–:,]?\s*(?:${SEASON_WORDS})\s*(\d+)${PART}$`, 'i'),
  // "Seks, Zweet en Tranen S1"
  /\s+[-–]?\s*S(\d{1,2})$/,
  // "Person of Interest: The Complete First Season", "The O.C. The Complete First Season"
  /\s*[-–:,]?\s*the complete (\w+) season$/i,
];

/** "4" -> 4, "3rd" -> 3, "First" -> 1; undefined when it isn't a number word. */
function seasonNumber(word: string): number | undefined {
  const digits = /^(\d+)(?:st|nd|rd|th)?$/i.exec(word);
  if (digits) return Number(digits[1]);
  return ORDINALS[word.toLowerCase()];
}

/** '18 -> 2018, '95 -> 1995 (anything later than next year is last century). */
function fullYear(twoDigits: number): number {
  const nextYear = (new Date().getFullYear() + 1) % 100;
  return twoDigits <= nextYear ? 2000 + twoDigits : 1900 + twoDigits;
}

/** Trailing tags that aren't part of the title. */
const FORMAT_TAG =
  /^(4k|uhd|4k uhd|hd|dubbed|subbed|extended|extended cut|director.s cut|theatrical)$/i;

/** Short all-caps channel prefix: "VRT - Onder De Radar". */
const CHANNEL_PREFIX = /^([A-Z0-9][A-Z0-9+&!]{1,9})\s+-\s+(.+)$/;

/**
 * Split a Prime tile title into the title to match plus hints.
 * Prefers false "no match" over a wrong match: anything uncertain becomes an
 * alternative title (lower confidence), not the main one.
 */
export function parsePrimeTitle(raw: string): ParsedTitle {
  let title = raw.replace(/\s+/g, ' ').trim();
  const alts: string[] = [];
  let season: number | undefined;
  let year: number | undefined;

  // Trailing [..] or (..): a region/format tag, a year, or an original title.
  const stripTrailingTags = () => {
    for (;;) {
      const m = /\s*[[(]([^\])]+)[\])]$/.exec(title);
      if (!m || m.index === 0) return;
      const inner = m[1]!.trim();
      title = title.slice(0, m.index).trim();
      const twoDigitYear = /^'(\d{2})$/.exec(inner); // "Magnum P.I. ('18)"
      if (/^(19|20)\d{2}$/.test(inner)) year = Number(inner);
      else if (twoDigitYear) year = fullYear(Number(twoDigitYear[1]));
      else if (/^[A-Z]{2}$/.test(inner) || FORMAT_TAG.test(inner)) {
        // "The Office [US]", "(4K UHD)": not part of the title
      } else alts.push(inner); // "Altijd Kerst (Forever Christmas)"
    }
  };

  // Tags can come after the season ("Bosch Season 1 (4K UHD)") or before it
  // ("Magnum P.I. ('18), Season 3"), so strip them on both sides.
  stripTrailingTags();
  for (const pattern of SEASON_SUFFIXES) {
    const m = pattern.exec(title);
    if (!m) continue;
    const n = seasonNumber(m[1]!);
    if (n) {
      season = n;
      title = title.slice(0, m.index).trim();
    }
    break;
  }
  stripTrailingTags();
  title = title.replace(/[\s,;:–-]+$/, '');

  const channel = CHANNEL_PREFIX.exec(title);
  if (channel) {
    alts.unshift(title);
    title = channel[2]!;
  }

  const result: ParsedTitle = {
    title,
    altTitles: [...new Set(alts)].filter((a) => a && a !== title),
  };
  if (season !== undefined) result.season = season;
  if (year !== undefined) result.year = year;
  return result;
}
