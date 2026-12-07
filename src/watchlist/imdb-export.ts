import type { NewWatchlistItem } from '@/db/user';

/**
 * The CSV file IMDb gives you under "Export" on a list. Only the `Const` column
 * (the IMDb id) is required, so there's no title matching at all; the name,
 * type and year are kept for titles the local IMDb data doesn't have.
 */

/** CSV with quoted fields, which may hold commas, quotes ("") and line breaks. */
export function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c !== '"') field += c;
      else if (text[i + 1] === '"') field += text[++i]!;
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (c !== '\r') field += c;
  }
  if (field || row.length) rows.push([...row, field]);
  return rows;
}

/** The titles in an IMDb export, or null when the file isn't one. */
export function readImdbExport(text: string, now: number): NewWatchlistItem[] | null {
  const [header = [], ...rows] = parseCsvRows(text.replace(/^\uFEFF/, ''));
  const column = (name: string) => header.findIndex((h) => h.trim().toLowerCase() === name);
  const id = column('const');
  if (id < 0) return null;
  const [title, type, year, created] = ['title', 'title type', 'year', 'created'].map(column);
  const cell = (row: string[], at: number | undefined) => row[at ?? -1]?.trim() ?? '';

  return rows.flatMap((row): NewWatchlistItem[] => {
    const tconst = cell(row, id);
    if (!/^tt\d{7,}$/.test(tconst)) return [];
    return [
      {
        tconst,
        title: cell(row, title) || tconst,
        year: Number(cell(row, year)) || 0,
        // "TV Series" and "TV Mini Series"; a "TV Movie" is a film.
        kind: /series/i.test(cell(row, type)) ? 'series' : 'movie',
        addedAt: Date.parse(cell(row, created)) || now,
        source: 'imdbCsv',
      },
    ];
  });
}
