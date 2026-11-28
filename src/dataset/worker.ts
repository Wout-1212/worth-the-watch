import type { BuildEvent, BuildProgress } from '@/shared/dataset-status';
import { buildDataset } from './build';

/**
 * The dataset-build worker's logic. Started by the offscreen document
 * (src/entrypoints/offscreen/main.ts) from the `dataset-worker` entrypoint,
 * which forwards our events to the background.
 */

export type WorkerCommand = { type: 'start'; episodes: boolean } | { type: 'cancel' };

/** Progress fires for every network chunk; a few updates a second is plenty. */
const PROGRESS_INTERVAL_MS = 250;

let controller: AbortController | null = null;

const emit = (event: BuildEvent) => self.postMessage(event);

/** Call once, inside the worker. */
export function startWorker(): void {
  self.onmessage = (e: MessageEvent<WorkerCommand>) => {
    if (e.data.type === 'cancel') controller?.abort();
    if (e.data.type === 'start' && !controller) void run(e.data.episodes);
  };
}

async function run(episodes: boolean): Promise<void> {
  controller = new AbortController();
  let lastEmit = 0;
  let lastPhase = '';
  const onProgress = (progress: BuildProgress) => {
    const now = Date.now();
    // Always report phase changes and the end of a phase; throttle the rest.
    const important = progress.phase !== lastPhase || progress.done === progress.total;
    if (!important && now - lastEmit < PROGRESS_INTERVAL_MS) return;
    lastEmit = now;
    lastPhase = progress.phase;
    emit({ type: 'progress', progress });
  };

  try {
    const info = await buildDataset({ onProgress, signal: controller.signal, episodes });
    emit({ type: 'done', info });
  } catch (err) {
    if (controller.signal.aborted) emit({ type: 'cancelled' });
    else emit({ type: 'error', message: err instanceof Error ? err.message : String(err) });
  } finally {
    controller = null;
  }
}
