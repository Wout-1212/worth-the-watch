import { browser } from 'wxt/browser';
import type { WorkerCommand } from '@/dataset/worker';
import type { BuildEvent } from '@/shared/dataset-status';
import { onMessage, sendMessage } from '@/shared/messaging';

/**
 * The offscreen document: a hidden page the background opens because a
 * service worker can't start a Web Worker or run minutes of work itself.
 * It only starts the worker and forwards its events to the background
 * (offscreen documents get chrome.runtime, nothing else).
 */

let worker: Worker | null = null;

function forward(event: BuildEvent): void {
  sendMessage('build:event', event).catch((err: unknown) => {
    console.warn('[Worth The Watch] could not reach the background', err);
  });
}

function stop(): void {
  worker?.terminate();
  worker = null;
}

const send = (command: WorkerCommand) => worker?.postMessage(command);

onMessage('offscreen:build', ({ data }) => {
  if (worker) return; // already building
  // Built from src/entrypoints/dataset-worker.ts; same origin as this page in dev and prod.
  worker = new Worker(browser.runtime.getURL('/dataset-worker.js'));
  worker.onmessage = (e: MessageEvent<BuildEvent>) => {
    forward(e.data);
    if (e.data.type !== 'progress') stop();
  };
  worker.onerror = (e) => {
    forward({ type: 'error', message: e.message || 'The build worker crashed' });
    stop();
  };
  send({ type: 'start', episodes: data.episodes });
});

onMessage('offscreen:cancel', () => {
  send({ type: 'cancel' });
});
