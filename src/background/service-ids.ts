import wikidataDisney from '@/data/wikidata-disney.json';
import type { TileQuery } from '@/shared/lookup-types';

/**
 * Service id → IMDb id, from Wikidata (CC0), shipped with the extension
 * (scripts/fetch-wikidata.mjs; refresh before a release). Exact matches for
 * titles the title matcher finds hard: localized titles ("Vaiana" = Moana,
 * "Rapunzel" = Tangled), renamed releases.
 *
 * Disney+ only for now: Wikidata knows about 1% of the Prime ids on the
 * tiles, but most Disney+ ones (docs/PROJECT.md §15.2). Netflix (P1874) can
 * follow with its adapter.
 */
const DISNEY: Readonly<Record<string, string>> = wikidataDisney.map;

/** The IMDb id for a query's service id, if Wikidata knows it. */
export function imdbIdFor(query: Pick<TileQuery, 'service' | 'serviceId'>): string | undefined {
  if (!query.serviceId) return undefined;
  if (query.service === 'disney') return DISNEY[query.serviceId.toLowerCase()];
  return undefined;
}
