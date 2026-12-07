import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';
import {
  cancelBuild,
  handleBuildEvent,
  recoverInterruptedBuild,
  startBuild,
} from '@/background/dataset-build';
import {
  ensureRefreshAlarm,
  maybeRefresh,
  REFRESH_ALARM,
  REFRESH_SOON_ALARM,
  scheduleSoonCheck,
} from '@/background/dataset-refresh';
import { maybeRefreshAirDates, setAirDates } from '@/background/air-dates';
import { updateActionBadge } from '@/background/action-badge';
import { onInstall } from '@/background/install';
import { lookupTiles, previewTitle } from '@/background/lookup';
import { clearMatchFix, saveMatchFix } from '@/background/match-fixes';
import {
  applyAutoStatuses,
  bumpRevision,
  getTileStatuses,
  setTileStatus,
} from '@/background/watched';
import { listCurrentlyWatching } from '@/background/follow-watching';
import { getTileListed, setTileListed } from '@/background/watchlist';
import { datasetStatus } from '@/shared/dataset-status';
import { onMessage } from '@/shared/messaging';

// MV3 service worker. It is started on demand and stopped when idle, so it
// must not keep state in variables; persistent state goes in storage/IndexedDB.
// Listeners are registered synchronously at the top so a message that wakes
// the worker is never missed.
export default defineBackground(() => {
  onMessage('dataset:start', () => startBuild({ automatic: false }));
  onMessage('dataset:cancel', () => cancelBuild());
  onMessage('build:event', ({ data }) => handleBuildEvent(data));
  onMessage('tiles:lookup', ({ data }) => lookupTiles(data));
  onMessage('status:get', ({ data }) => getTileStatuses(data));
  onMessage('status:set', ({ data }) => setTileStatus(data));
  onMessage('status:auto', ({ data }) => applyAutoStatuses(data));
  onMessage('watchlist:get', ({ data }) => getTileListed(data));
  onMessage('watchlist:set', ({ data }) => setTileListed(data));
  onMessage('airdates:set', ({ data }) => setAirDates(data));
  onMessage('match:preview', ({ data }) => previewTitle(data));
  onMessage('match:set', ({ data }) => saveMatchFix(data));
  onMessage('match:clear', ({ data }) => clearMatchFix(data));

  // The weekly automatic update: an alarm checks every few hours whether it's due.
  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name !== REFRESH_ALARM && alarm.name !== REFRESH_SOON_ALARM) return;
    void maybeRefresh();
    void maybeRefreshAirDates();
  });

  browser.runtime.onInstalled.addListener(({ reason }) => {
    // First install: the welcome page (mode choice, IMDb data download).
    void onInstall(reason);
    void ensureRefreshAlarm();
  });
  browser.runtime.onStartup.addListener(() => {
    void ensureRefreshAlarm();
    void scheduleSoonCheck();
  });

  // The toolbar icon follows the build ("!" until the first download, then "37%" while building).
  datasetStatus.watch(() => void updateActionBadge());
  onMessage('dataset:changed', () => updateActionBadge());

  void recoverInterruptedBuild().then(() => updateActionBadge());
  void listCurrentlyWatching().then((added) => (added ? bumpRevision() : undefined));
  void ensureRefreshAlarm();
});
