import { UI_LOCALE } from './locale';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/**
 * "3 days ago", "in 6 hours", "5 minutes ago": for "updated …" and "next
 * update …" lines. Picks the largest unit that fits and rounds it.
 */
export function relativeTime(at: number, now = Date.now(), locale = UI_LOCALE): string {
  const diff = at - now;
  const abs = Math.abs(diff);
  const format = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  if (abs < HOUR) return format.format(Math.round(diff / MINUTE), 'minute');
  if (abs < DAY) return format.format(Math.round(diff / HOUR), 'hour');
  return format.format(Math.round(diff / DAY), 'day');
}
