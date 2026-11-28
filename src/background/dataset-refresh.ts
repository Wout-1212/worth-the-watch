import { browser } from 'wxt/browser';
import { getDatasetInfo } from '@/db/imdb';
import { datasetRefresh, datasetStatus } from '@/shared/dataset-status';
import { settings } from '@/shared/settings';
import { startBuild } from './dataset-build';
import { refreshPlan } from './refresh-plan';

/**
 * The automatic weekly rebuild of the IMDb data. An alarm checks every few
 * hours whether an update is due (refreshPlan), rather than one exact weekly
 * alarm: a PC that was asleep or a browser that was closed at that moment
 * then simply catches up at the next check.
 */

export const REFRESH_ALARM = 'dataset-refresh';
/** One-off check shortly after the browser starts (not at once: let the browser settle first). */
export const REFRESH_SOON_ALARM = 'dataset-refresh-soon';
const CHECK_EVERY_MINUTES = 360;

/** Create the check alarm if it doesn't exist (alarms usually survive restarts, but not always). */
export async function ensureRefreshAlarm(): Promise<void> {
  if (await browser.alarms.get(REFRESH_ALARM)) return;
  await browser.alarms.create(REFRESH_ALARM, {
    delayInMinutes: 1,
    periodInMinutes: CHECK_EVERY_MINUTES,
  });
}

/**
 * Check once, a minute from now. An alarm rather than setTimeout: the service
 * worker may be stopped before a timer fires.
 */
export async function scheduleSoonCheck(): Promise<void> {
  await browser.alarms.create(REFRESH_SOON_ALARM, { delayInMinutes: 1 });
}

/** Data saving switched on (best effort: desktop browsers rarely report it). */
function savingData(): boolean {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return connection?.saveData === true;
}

/** Start a rebuild if one is due. Returns whether it started one. */
export async function maybeRefresh(
  start: (options: { automatic: boolean }) => Promise<void> = startBuild,
  now = Date.now(),
): Promise<boolean> {
  if (savingData()) return false;
  const [info, status, current, history] = await Promise.all([
    getDatasetInfo(),
    datasetStatus.getValue(),
    settings.getValue(),
    datasetRefresh.getValue(),
  ]);
  const plan = refreshPlan({ info, status, settings: current, history, now });
  if (!plan.due) return false;
  console.info(`[Worth The Watch] automatic IMDb data update (${plan.reason})`);
  await start({ automatic: true });
  return true;
}
