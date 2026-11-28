import { browser } from 'wxt/browser';
import { i18n } from '#i18n';
import { getDatasetInfo } from '@/db/imdb';
import { datasetStatus, overallProgress, type DatasetStatus } from '@/shared/dataset-status';

/**
 * The toolbar icon's badge: "!" while the IMDb data still has to be
 * downloaded (so someone who closed the welcome page sees setup isn't done),
 * the percentage while it builds, nothing otherwise. Idea from
 * Lwolf12/show-imdb-ratings (MIT).
 */

export type ActionBadgeMessage = 'actionSetup' | 'actionBuilding' | 'extName';

export interface ActionBadge {
  text: string;
  title: string;
}

export function actionBadge(
  hasData: boolean,
  status: DatasetStatus,
  t: (key: ActionBadgeMessage, substitutions?: string[]) => string,
): ActionBadge {
  if (status.state === 'building') {
    const percent = `${Math.floor(overallProgress(status.progress) * 100)}%`;
    return { text: percent, title: t('actionBuilding', [percent]) };
  }
  if (!hasData) return { text: '!', title: t('actionSetup') };
  return { text: '', title: t('extName') };
}

let last = '';

/** Apply the badge for the current state; skips the browser calls when nothing changed. */
export async function updateActionBadge(): Promise<void> {
  const [info, status] = await Promise.all([getDatasetInfo(), datasetStatus.getValue()]);
  const badge = actionBadge(!!info, status, (key, subs) =>
    (i18n.t as (key: string, substitutions?: string[]) => string)(key, subs),
  );
  const key = `${badge.text}|${badge.title}`;
  if (key === last) return;
  last = key;
  await Promise.all([
    browser.action.setBadgeText({ text: badge.text }),
    browser.action.setBadgeBackgroundColor({ color: '#f5c518' }),
    browser.action.setBadgeTextColor?.({ color: '#18181b' }),
    browser.action.setTitle({ title: badge.title }),
  ]);
}

/** Tests: forget what was applied last. */
export function resetActionBadge(): void {
  last = '';
}
