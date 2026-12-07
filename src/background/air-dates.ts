import { airSchedule, type AirSchedule } from '@/shared/air-schedule';
import { isoDay, type AirEntry } from '@/shared/series-progress';
import { settings } from '@/shared/settings';

/**
 * Release dates from TVmaze (https://www.tvmaze.com, CC BY-SA). Off unless the
 * user turns it on. The whole upcoming schedule is downloaded and looked
 * through here, so TVmaze never learns which shows you follow.
 */

export const SCHEDULE_URL = 'https://api.tvmaze.com/schedule/full';

const REFRESH_AFTER = 3 * 86_400_000;

/** The parts of an episode in TVmaze's answer that we read. */
interface ScheduleEpisode {
  season?: number | null;
  number?: number | null;
  airdate?: string | null;
  _embedded?: { show?: { externals?: { imdb?: string | null } } };
}

/**
 * Per show: the next episode and every season premiere. Dates that have passed
 * are kept from the previous download (TVmaze only lists the future), which is
 * how we still know when a season came out.
 */
export function compactSchedule(
  episodes: ScheduleEpisode[],
  previous: AirSchedule | null,
  today: string,
): AirSchedule['shows'] {
  const upcoming = new Map<string, AirEntry[]>();
  for (const e of episodes) {
    const imdb = e._embedded?.show?.externals?.imdb;
    if (!imdb || !e.season || !e.number || !e.airdate) continue;
    const list = upcoming.get(imdb) ?? [];
    list.push([e.season, e.number, e.airdate]);
    upcoming.set(imdb, list);
  }

  const shows: AirSchedule['shows'] = {};
  for (const [imdb, list] of upcoming) {
    list.sort((a, b) => a[2].localeCompare(b[2]) || a[1] - b[1]);
    shows[imdb] = list.filter(([, number], i) => i === 0 || number === 1);
  }
  for (const [imdb, old] of Object.entries(previous?.shows ?? {})) {
    // A season that had a date and has none now was postponed: only the past stays.
    const past = old.filter(([, , date]) => date <= today);
    if (!past.length) continue;
    const fresh = shows[imdb] ?? [];
    const known = new Set(fresh.map(([s, n]) => `${s}:${n}`));
    shows[imdb] = [...past.filter(([s, n]) => !known.has(`${s}:${n}`)), ...fresh];
  }
  return shows;
}

/** Download and store the schedule. Throws when TVmaze can't be reached. */
export async function refreshAirDates(now = Date.now()): Promise<void> {
  const response = await fetch(SCHEDULE_URL);
  if (!response.ok) throw new Error(`TVmaze answered ${response.status}`);
  const episodes = (await response.json()) as ScheduleEpisode[];
  const shows = compactSchedule(episodes, await airSchedule.getValue(), isoDay(new Date(now)));
  await airSchedule.setValue({ fetchedAt: now, shows });
}

/** Called from the periodic alarm. */
export async function maybeRefreshAirDates(now = Date.now()): Promise<void> {
  if (!(await settings.getValue()).airDates) return;
  const stored = await airSchedule.getValue();
  if (stored && now - stored.fetchedAt < REFRESH_AFTER) return;
  await refreshAirDates(now).catch((err: unknown) =>
    console.warn('[Worth The Watch] updating release dates failed', err),
  );
}

/** The user switched release dates on or off. Answers whether it worked. */
export async function setAirDates(on: boolean): Promise<boolean> {
  if (on) {
    try {
      await refreshAirDates();
    } catch (err) {
      console.warn('[Worth The Watch] downloading release dates failed', err);
      return false;
    }
  } else await airSchedule.removeValue();
  await settings.setValue({ ...(await settings.getValue()), airDates: on });
  return true;
}
