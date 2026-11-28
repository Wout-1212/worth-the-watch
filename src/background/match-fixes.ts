import { getMatchFixes, removeMatchFix, setMatchFix, type MatchFixRecord } from '@/db/user';
import type { MatchFixRequest, TileQuery } from '@/shared/lookup-types';
import { matchFixKey } from '@/shared/match-fix-key';
import { matchesRevision } from '@/shared/user-state';

/**
 * The user's match fixes, as the background uses them: every tile lookup
 * checks for a fix first (src/background/lookup.ts). Kept in memory while the
 * service worker lives (loaded once, updated on every change), so a lookup
 * costs no extra database read.
 */

let fixes: Promise<Map<string, MatchFixRecord>> | null = null;

function loaded(): Promise<Map<string, MatchFixRecord>> {
  fixes ??= getMatchFixes().then((list) => new Map(list.map((f) => [f.key, f])));
  return fixes;
}

/** The fix for this query's title, if the user made one. */
export async function fixFor(query: TileQuery): Promise<MatchFixRecord | undefined> {
  return (await loaded()).get(matchFixKey(query.service, query.type, query.title));
}

const TCONST = /^tt\d{7,}$/;

export async function saveMatchFix(request: MatchFixRequest): Promise<void> {
  if (request.tconst !== null && !TCONST.test(request.tconst)) {
    throw new Error(`Not an IMDb id: ${request.tconst}`);
  }
  const record = await setMatchFix({
    key: matchFixKey(request.service, request.type, request.title),
    service: request.service,
    ...(request.type && { type: request.type }),
    title: request.title,
    rawTitle: request.rawTitle,
    tconst: request.tconst,
    ...(request.serviceId && { serviceId: request.serviceId }),
  });
  (await loaded()).set(record.key, record);
  await bump();
}

export async function clearMatchFix(key: string): Promise<void> {
  await removeMatchFix(key);
  (await loaded()).delete(key);
  await bump();
}

/** Every tab looks its tiles up again (they watch this number). */
async function bump(): Promise<void> {
  await matchesRevision.setValue((await matchesRevision.getValue()) + 1);
}

/** Tests: forget the in-memory copy. */
export function resetMatchFixCache(): void {
  fixes = null;
}
