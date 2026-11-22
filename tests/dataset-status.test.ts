import { describe, expect, it } from 'vitest';
import { overallProgress } from '@/shared/dataset-status';

describe('overallProgress', () => {
  it('starts at 0 and ends at 1', () => {
    expect(overallProgress({ phase: 'ratings', done: 0, total: 100 })).toBe(0);
    expect(overallProgress({ phase: 'writing', done: 10, total: 10 })).toBeCloseTo(1);
  });

  it('never goes backwards across phases', () => {
    const steps = [
      overallProgress({ phase: 'ratings', done: 100, total: 100 }),
      overallProgress({ phase: 'titles', done: 0, total: 100 }),
      overallProgress({ phase: 'titles', done: 50, total: 100 }),
      overallProgress({ phase: 'indexing', done: 0, total: 1 }),
      overallProgress({ phase: 'writing', done: 0, total: 10 }),
    ];
    expect([...steps].sort((a, b) => a - b)).toEqual(steps);
  });

  it('treats an unknown total as the start of the phase', () => {
    expect(overallProgress({ phase: 'titles', done: 123, total: 0 })).toBe(
      overallProgress({ phase: 'titles', done: 0, total: 100 }),
    );
  });
});
