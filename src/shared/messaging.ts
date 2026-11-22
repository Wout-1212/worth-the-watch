import { defineExtensionMessaging } from '@webext-core/messaging';
import type { BuildEvent } from './dataset-status';

/**
 * Every message between the parts of the extension, with its payload type.
 * Each message type may have only one handler per context (library rule).
 *
 *   dashboard ──dataset:start/cancel──▶ background
 *   background ──offscreen:build/cancel──▶ offscreen document (runs the worker)
 *   offscreen ──build:event──▶ background (writes datasetStatus)
 */
interface ProtocolMap {
  'dataset:start'(): void;
  'dataset:cancel'(): void;
  'offscreen:build'(): void;
  'offscreen:cancel'(): void;
  'build:event'(event: BuildEvent): void;
}

export const { sendMessage, onMessage } = defineExtensionMessaging<ProtocolMap>();
