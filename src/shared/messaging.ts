import { defineExtensionMessaging } from '@webext-core/messaging';
import type { BuildEvent } from './dataset-status';
import type {
  AutoStatusChange,
  StatusChange,
  TileLookup,
  TileQuery,
  WatchStatus,
} from './lookup-types';

/**
 * Every message between the parts of the extension, with its payload type.
 * Each message type may have only one handler per context (library rule).
 *
 *   dashboard ──dataset:start/cancel──▶ background
 *   background ──offscreen:build/cancel──▶ offscreen document (runs the worker)
 *   offscreen ──build:event──▶ background (writes datasetStatus)
 *   content script ──tiles:lookup──▶ background (matcher + IMDb DB) ──▶ answers
 *   content script ──status:get/set──▶ background (user DB, active profile)
 */
interface ProtocolMap {
  'tiles:lookup'(queries: TileQuery[]): TileLookup[];
  /** Statuses of these IMDb ids for the active profile; ids without a status are left out. */
  'status:get'(tconsts: string[]): Record<string, WatchStatus>;
  'status:set'(change: StatusChange): void;
  /** Detected statuses (progress bars, history import); answers how many actually changed. */
  'status:auto'(changes: AutoStatusChange[]): number;
  'dataset:start'(): void;
  'dataset:cancel'(): void;
  /** `episodes`: also read IMDb's episodes file ("ratings + tracking" mode). */
  'offscreen:build'(options: { episodes: boolean }): void;
  'offscreen:cancel'(): void;
  'build:event'(event: BuildEvent): void;
}

export const { sendMessage, onMessage } = defineExtensionMessaging<ProtocolMap>();
