import type { WatchStatus } from './lookup-types';

/**
 * Where you are in a series: caught up, a new season to see, or one coming.
 *
 * Which seasons are out comes from IMDb's episode counts, which can include
 * announced episodes and have no dates. TVmaze's schedule (optional) says
 * when things air, and corrects that.
 */

/** One episode TVmaze expects or expected: [season, episode, "2027-03-12"]. */
export type AirEntry = [season: number, episode: number, date: string];

/** A season counts as new this long after it started. */
export const NEW_FOR_DAYS = 90;

export interface SeriesFacts {
  /** IMDb episodes per season (index 0 = season 1). */
  seasons: number[];
  /** 0 = still running (or unknown). */
  endYear: number;
  schedule: AirEntry[];
  /** "2026-12-07" */
  today: string;
}

/** The latest season that has started; 0 = unknown. */
export function airedSeason({ seasons, schedule, today }: SeriesFacts): number {
  let listed = seasons.length;
  // IMDb lists an announced season as one or two episodes: that isn't out yet.
  while (
    listed &&
    (!seasons[listed - 1] || (seasons[listed - 1]! <= 2 && seasons[listed - 2]! > 3))
  ) {
    listed--;
  }
  // Some shows number seasons by year on TVmaze: leave those out.
  const usable = schedule.filter(([season]) => !listed || season <= listed + 2);
  let started = 0;
  for (const [season, episode, date] of usable) {
    if (date <= today) started = Math.max(started, season);
    else {
      // Announced: it isn't out yet, whatever IMDb lists. Unless this is a later episode of it.
      listed = Math.min(listed, episode > 1 ? season : season - 1);
      if (episode > 1) started = Math.max(started, season);
    }
  }
  return Math.max(started, listed);
}

export interface SeriesProgress {
  /** `newSeason`: one came out recently and you haven't seen it. */
  label: 'caughtUp' | 'newSeason' | null;
  /** The next season with a date. */
  next: { season: number; date: string } | null;
}

export function seriesProgress(
  facts: SeriesFacts,
  { status, seenThrough }: { status?: WatchStatus; seenThrough?: number },
): SeriesProgress {
  const { schedule, today, endYear } = facts;
  const aired = airedSeason(facts);
  const coming = schedule
    .filter(([season, episode, date]) => episode === 1 && date > today && season > aired)
    .sort((a, b) => a[2].localeCompare(b[2]))[0];
  const next = coming ? { season: coming[0], date: coming[2] } : null;

  if (status === 'not_interested') return { label: null, next: null };
  // Watched without a season on record means: everything that was out.
  const seen = seenThrough ?? (status === 'watched' ? aired : 0);
  const since = new Date(Date.parse(today) - NEW_FOR_DAYS * 86_400_000).toISOString().slice(0, 10);
  const isNew =
    seen > 0 &&
    schedule.some(
      ([season, episode, date]) =>
        episode === 1 && season > seen && season <= aired && date <= today && date >= since,
    );
  if (isNew) return { label: 'newSeason', next };
  const caughtUp = !endYear && aired > 0 && seen >= aired;
  return { label: caughtUp ? 'caughtUp' : null, next };
}

/** Today as the schedule writes dates, in the viewer's own time zone. */
export function isoDay(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
