import wikidataDisney from '@/data/wikidata-disney.json';
import wikidataNetflix from '@/data/wikidata-netflix.json';
import type { TileQuery } from '@/shared/lookup-types';

/**
 * Service id → IMDb id, from Wikidata (CC0), shipped with the extension
 * (scripts/fetch-wikidata.mjs; refresh before a release). Exact matches for
 * titles the title matcher finds hard: localized titles ("Vaiana" = Moana,
 * "Rapunzel" = Tangled), renamed releases.
 *
 * Disney+ and Netflix (P1874) only: Wikidata knows about 1% of the Prime ids
 * on the tiles, but most Disney+ ones (docs/PROJECT.md §15.2).
 */
const DISNEY: Readonly<Record<string, string>> = wikidataDisney.map;
const NETFLIX: Readonly<Record<string, string>> = wikidataNetflix.map;

/** The IMDb id for a query's service id, if Wikidata knows it. */
export function imdbIdFor(query: Pick<TileQuery, 'service' | 'serviceId'>): string | undefined {
  if (!query.serviceId) return undefined;
  if (query.service === 'disney') return DISNEY[query.serviceId.toLowerCase()];
  if (query.service === 'netflix') return NETFLIX[query.serviceId];
  return undefined;
}
