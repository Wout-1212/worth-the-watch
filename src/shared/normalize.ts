/**
 * Normalise a title so that small differences in writing don't prevent a
 * match: "Amélie", "AMELIE" and "Amelie!" all become "amelie".
 *
 * Used for both sides of a match: when building the IMDb title index and
 * when looking up a title read from a streaming tile. Changing this function
 * changes the index, so it requires a dataset rebuild (bump DATASET_FORMAT).
 *
 * Steps:
 * 1. NFKD, remove accents (U+0300–U+036F), then NFC: "é" -> "e", "ﬁ" -> "fi".
 *    Only those accents: other marks carry meaning (Japanese "ガ" ≠ "カ"),
 *    and NFC puts back what NFKD split up (Korean syllables, Japanese kana).
 * 2. Lower case.
 * 3. "&" -> "and" ("Fast & Furious" = "Fast and Furious").
 * 4. Apostrophes vanish without a space ("Schindler's" -> "schindlers").
 * 5. Everything that isn't a letter or digit (any script) becomes a space.
 * 6. Collapse and trim spaces.
 */
export function normalizeTitle(title: string): string {
  return title
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’‘`´]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/ {2,}/g, ' ');
}
