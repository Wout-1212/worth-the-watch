/**
 * Disney+ titles → the title to match plus alternatives. Each rule comes from
 * a real miss in the measurement on the user's Disney+ (docs/ADAPTERS.md,
 * "Matching"). Disney+-only on purpose: Prime's results can't change.
 *
 * Prefers "no match" over a wrong match: anything uncertain becomes an
 * alternative title (the matcher trusts those less), not the main one.
 */

export interface DisneyParsedTitle {
  title: string;
  altTitles: string[];
  year?: number;
}

const ROMAN: Record<string, string> = { '2': 'II', '3': 'III', '4': 'IV', '5': 'V', '6': 'VI' };

/** Studio credits in front of the title. The title without them is the main one. */
const PREFIXES = [
  /^Marvel Studios['’]\s+/i, // "Marvel Studios' The Avengers"
  /^Disney\s*[•·]?\s*Pixar['’]?s?\s+/i, // "Disney Pixar Binnenstebuiten", "Disney•Pixar's …"
  /^Disney['’]s\s+/i, // "Disney's A Christmas Carol"
  /^Tim Burton['’]s\s+/i,
];

/** Tags after the title that aren't part of it. */
const SUFFIX_TAGS = [
  /\s*\((?:shorts?|series|serie|korte films?)\)$/i, // "(Shorts)", "(Series)"
  /\s*\((?:season|seizoen|saison|staffel)\s*\d+\)$/i, // "(Season 1)"
  /\s*[-–:]\s*(?:season|seizoen|saison|staffel)\s*\d+$/i, // "- Season 1"
];

export function parseDisneyTitle(raw: string): DisneyParsedTitle {
  let title = raw.replace(/[™®©]/g, '').replace(/\s+/g, ' ').trim();
  const alts: string[] = [];
  let year: number | undefined;

  // Trailing tags and a trailing year, in any order: "… (Series) (2025)".
  for (let changed = true; changed;) {
    changed = false;
    const y = /\s*\(((?:19|20)\d{2})\)$/.exec(title);
    if (y) {
      year ??= Number(y[1]);
      title = title.slice(0, y.index).trim();
      changed = true;
    }
    for (const tag of SUFFIX_TAGS) {
      if (tag.test(title)) {
        title = title.replace(tag, '').trim();
        changed = true;
      }
    }
  }

  // "Royal Tenenbaums, The" → "The Royal Tenenbaums".
  const inverted = /^(.+),\s*(The|A|An|De|Het)$/i.exec(title);
  if (inverted) title = `${inverted[2]} ${inverted[1]}`;

  // Studio credit in front: matched without it, the full title as an alternative.
  for (const prefix of PREFIXES) {
    if (prefix.test(title)) {
      alts.push(title);
      title = title.replace(prefix, '').trim();
      break;
    }
  }

  // "Star Wars: The Force Awakens (Episode VII)" → IMDb's "Star Wars: Episode VII - The Force Awakens".
  const episode = /^(.+?):\s*(.+?)\s*\((Episode\s+[IVX]+)\)$/i.exec(title);
  if (episode) {
    title = `${episode[1]}: ${episode[2]}`;
    alts.unshift(`${episode[1]}: ${episode[3]} - ${episode[2]}`);
  }

  // Dutch articles and words: "De Grinch" → "The Grinch", "PAW Patrol: De Film" → "…: The Movie".
  const dutch = /^(De|Het|Een)\s+(.+)$/.exec(title);
  if (dutch) alts.push(`${dutch[1] === 'Een' ? 'A' : 'The'} ${dutch[2]}`);
  if (/:\s*De Film$/i.test(title)) alts.push(title.replace(/:\s*De Film$/i, ': The Movie'));

  // Sequel numbers: "Frozen 2" ↔ "Frozen II", "Ice Age 3: Dawn of the Dinosaurs" → "Ice Age: …".
  const sequel = /^(.+?)\s(\d)$/.exec(title);
  if (sequel && ROMAN[sequel[2]!]) alts.push(`${sequel[1]} ${ROMAN[sequel[2]!]}`);
  const numberedSubtitle = /^(.+?)\s\d:\s(.+)$/.exec(title);
  if (numberedSubtitle) alts.push(`${numberedSubtitle[1]}: ${numberedSubtitle[2]}`);

  // Spelled-out letters: "Z-O-M-B-I-E-S 4" → "ZOMBIES 4".
  if (/\b[A-Z](?:-[A-Z]){2,}\b/.test(title)) {
    alts.push(title.replace(/\b[A-Z](?:-[A-Z]){2,}\b/g, (m) => m.replace(/-/g, '')));
  }

  const result: DisneyParsedTitle = {
    title,
    altTitles: [...new Set(alts)].filter((a) => a && a.toLowerCase() !== title.toLowerCase()),
  };
  if (year !== undefined) result.year = year;
  return result;
}

/** Branding Disney+ glues onto the title in card labels. */
const BRANDS = [
  'Disney+ Original',
  'Hulu Original Series',
  'Hulu Original',
  'Hulu Generic',
  'Star Original',
  'Star+ Original',
  'Disney+ Exclusive',
];

/**
 * Where the title ends in a card's aria-label (Dutch and English interface):
 * "Star Classificatie 14+ Releasedatum 2016. Genre … Selecteer voor informatie …",
 * "How I Met Your Mother Seizoen 7, aflevering 9, … Nog 22 minuten".
 */
const LABEL_END =
  /\s(?:Classificatie|Rating|Rated|Releasedatum|Release date|Released|Genre|Selecteer|Select|Seizoen\s+\d+|Season\s+\d+|Nog\s+\d+|\d+\s+(?:uur|minuten|hours?|minutes?)\s+(?:remaining|over))\b/i;

export interface LabelInfo {
  title: string;
  year?: number;
  /** The label names a season or episode: it's a series. */
  series: boolean;
}

/**
 * The fallback when Disney+'s own data hasn't arrived for a card: read the
 * card's aria-label. Interface-language dependent (Dutch and English known).
 */
export function parseCardLabel(label: string): LabelInfo {
  const text = label.replace(/\s+/g, ' ').trim();
  const end = LABEL_END.exec(text);
  let title = (end ? text.slice(0, end.index) : text).trim();
  // Branding can sit right after the title or right before the "Selecteer…" part.
  for (let changed = true; changed;) {
    changed = false;
    for (const brand of BRANDS) {
      if (title.endsWith(` ${brand}`)) {
        title = title.slice(0, -brand.length - 1).trim();
        changed = true;
      }
    }
  }
  const year = /(?:Releasedatum|Release date|Released)\s+((?:19|20)\d{2})/i.exec(text)?.[1];
  const info: LabelInfo = {
    title,
    series: /\b(?:Seizoen|Season)\s+\d+/i.test(text),
  };
  if (year) info.year = Number(year);
  return info;
}
