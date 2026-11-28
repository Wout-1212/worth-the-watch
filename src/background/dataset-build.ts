import { browser } from 'wxt/browser';
import { datasetRefresh, datasetStatus, type BuildEvent } from '@/shared/dataset-status';
import { sendMessage } from '@/shared/messaging';
import { settings } from '@/shared/settings';

/**
 * Background side of the dataset build: opens the offscreen document,
 * records progress in `datasetStatus` and closes the document when done.
 * The service worker may be stopped mid-build; that's fine, because every
 * progress message from the offscreen document wakes it up again and all
 * state is in storage.
 */

const OFFSCREEN_URL = 'offscreen.html';

async function hasOffscreenDocument(): Promise<boolean> {
  return browser.offscreen.hasDocument();
}

async function openOffscreenDocument(): Promise<void> {
  if (await hasOffscreenDocument()) return;
  await browser.offscreen.createDocument({
    url: OFFSCREEN_URL,
    reasons: ['WORKERS'],
    justification: 'Download and index the IMDb dataset in a Web Worker',
  });
}

async function closeOffscreenDocument(): Promise<void> {
  if (await hasOffscreenDocument()) await browser.offscreen.closeDocument();
}

/**
 * @param automatic Started by the weekly refresh (dataset-refresh.ts) rather
 *   than the "Update now" button: its failures count for the retry wait.
 */
export async function startBuild({ automatic = false } = {}): Promise<void> {
  const status = await datasetStatus.getValue();
  if (status.state === 'building' && (await hasOffscreenDocument())) return; // already running

  const now = Date.now();
  if (automatic) {
    await datasetRefresh.setValue({ ...(await datasetRefresh.getValue()), lastAttemptAt: now });
  }
  await datasetStatus.setValue({
    state: 'building',
    startedAt: now,
    progress: { phase: 'ratings', done: 0, total: 0 },
    ...(automatic && { automatic }),
  });
  try {
    await openOffscreenDocument();
    // The episodes file (56 MB) only serves watched tracking: ratings-only mode skips it.
    const { mode } = await settings.getValue();
    await sendMessage('offscreen:build', { episodes: mode === 'ratingsAndTracking' });
  } catch (err) {
    await datasetStatus.setValue({
      state: 'failed',
      at: Date.now(),
      message: err instanceof Error ? err.message : String(err),
      ...(automatic && { automatic }),
    });
    if (automatic) await countFailure();
    await closeOffscreenDocument();
  }
}

/** One more failed or cancelled automatic attempt: the next one waits longer. */
async function countFailure(): Promise<void> {
  const history = await datasetRefresh.getValue();
  await datasetRefresh.setValue({ ...history, failures: history.failures + 1 });
}

export async function cancelBuild(): Promise<void> {
  if (await hasOffscreenDocument()) await sendMessage('offscreen:cancel');
}

export async function handleBuildEvent(event: BuildEvent): Promise<void> {
  switch (event.type) {
    case 'progress': {
      const status = await datasetStatus.getValue();
      const building = status.state === 'building' ? status : null;
      await datasetStatus.setValue({
        state: 'building',
        startedAt: building?.startedAt ?? Date.now(),
        progress: event.progress,
        ...(building?.automatic && { automatic: true }),
      });
      return;
    }
    default:
      break;
  }
  const status = await datasetStatus.getValue();
  const automatic = status.state === 'building' && status.automatic === true;
  switch (event.type) {
    case 'done':
      await datasetStatus.setValue({ state: 'idle' });
      // Any successful build (also "Update now") ends a run of failures.
      await datasetRefresh.setValue({ ...(await datasetRefresh.getValue()), failures: 0 });
      break;
    case 'cancelled':
      await datasetStatus.setValue({
        state: 'cancelled',
        at: Date.now(),
        ...(automatic && { automatic }),
      });
      // Cancelling an automatic update means "not now": wait before trying again.
      if (automatic) await countFailure();
      break;
    case 'error':
      await datasetStatus.setValue({
        state: 'failed',
        at: Date.now(),
        message: event.message,
        ...(automatic && { automatic }),
      });
      if (automatic) await countFailure();
      break;
  }
  await closeOffscreenDocument();
}

/**
 * On service-worker start: a "building" status without an offscreen document
 * means the browser was closed (or crashed) mid-build. The old data is still
 * live (A/B slots), so this is only a status fix.
 */
export async function recoverInterruptedBuild(): Promise<void> {
  const status = await datasetStatus.getValue();
  if (status.state === 'building' && !(await hasOffscreenDocument())) {
    await datasetStatus.setValue({
      state: 'failed',
      at: Date.now(),
      message: 'The build was interrupted (browser closed?). Start it again.',
    });
  }
}
