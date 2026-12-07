import { defineExtensionMessaging } from '@webext-core/messaging';
import type { BuildEvent } from './dataset-status';
import type {
  AutoStatusChange,
  MatchedTitle,
  MatchFixRequest,
  StatusChange,
  TileLookup,
  TileQuery,
  WatchlistChange,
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
 *   content script ──watchlist:get/set──▶ background (user DB, active profile)
 *   content script / dashboard ──match:preview/set/clear──▶ background (match fixes)
 */
interface ProtocolMap {
  'tiles:lookup'(queries: TileQuery[]): TileLookup[];
  /** Statuses of these IMDb ids for the active profile; ids without a status are left out. */
  'status:get'(tconsts: string[]): Record<string, WatchStatus>;
  'status:set'(change: StatusChange): void;
  /** Detected statuses (progress bars, history import); answers how many actually changed. */
  'status:auto'(changes: AutoStatusChange[]): number;
  /** Which of these IMDb ids are on the active profile's watchlist. */
  'watchlist:get'(tconsts: string[]): string[];
  'watchlist:set'(change: WatchlistChange): void;
  /** Turn TVmaze release dates on (downloads them) or off; answers whether it worked. */
  'airdates:set'(on: boolean): boolean;
  /** The title an IMDb id points to (in the local data), to preview a match fix. */
  'match:preview'(tconst: string): MatchedTitle | null;
  'match:set'(fix: MatchFixRequest): void;
  /** Undo a fix (key from matchFixKey). */
  'match:clear'(key: string): void;
  'dataset:start'(): void;
  'dataset:cancel'(): void;
  /** The IMDb data was deleted from a page: update the toolbar icon. */
  'dataset:changed'(): void;
  /** `episodes`: also read IMDb's episodes file ("ratings + tracking" mode). */
  'offscreen:build'(options: { episodes: boolean }): void;
  'offscreen:cancel'(): void;
  'build:event'(event: BuildEvent): void;
}

export const { sendMessage, onMessage } = defineExtensionMessaging<ProtocolMap>();
