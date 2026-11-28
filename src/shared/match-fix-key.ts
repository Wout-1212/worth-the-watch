import type { StreamingService } from './lookup-types';
import { normalizeTitle } from './normalize';

/**
 * Which tiles a match fix applies to: the same cleaned title and type on the
 * same service. Year and alternative titles are left out on purpose: Prime
 * only knows the year for rows loaded with the page, so a key with the year
 * would miss the same title in rows loaded later.
 */
export function matchFixKey(
  service: StreamingService,
  type: 'movie' | 'series' | undefined,
  title: string,
): string {
  return `${service}:${type ?? 'any'}:${normalizeTitle(title)}`;
}
