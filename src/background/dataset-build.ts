import { browser } from 'wxt/browser';
import { datasetStatus, type BuildEvent } from '@/shared/dataset-status';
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

export async function startBuild(): Promise<void> {
  const status = await datasetStatus.getValue();
  if (status.state === 'building' && (await hasOffscreenDocument())) return; // already running

  await datasetStatus.setValue({
    state: 'building',
    startedAt: Date.now(),
    progress: { phase: 'ratings', done: 0, total: 0 },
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
    });
    await closeOffscreenDocument();
  }
}

export async function cancelBuild(): Promise<void> {
  if (await hasOffscreenDocument()) await sendMessage('offscreen:cancel');
}

export async function handleBuildEvent(event: BuildEvent): Promise<void> {
  switch (event.type) {
    case 'progress': {
      const status = await datasetStatus.getValue();
      const startedAt = status.state === 'building' ? status.startedAt : Date.now();
      await datasetStatus.setValue({ state: 'building', startedAt, progress: event.progress });
      return;
    }
    case 'done':
      await datasetStatus.setValue({ state: 'idle' });
      break;
    case 'cancelled':
      await datasetStatus.setValue({ state: 'cancelled', at: Date.now() });
      break;
    case 'error':
      await datasetStatus.setValue({ state: 'failed', at: Date.now(), message: event.message });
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
