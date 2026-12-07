import { storage } from 'wxt/utils/storage';
import type { AirEntry } from './series-progress';

/** TVmaze's schedule, cut down to what we use. Reference data, not user data. */
export interface AirSchedule {
  fetchedAt: number;
  /** By IMDb id. */
  shows: Record<string, AirEntry[]>;
}

export const airSchedule = storage.defineItem<AirSchedule | null>('local:airSchedule', {
  fallback: null,
  version: 1,
});
