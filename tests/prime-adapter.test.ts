import { describe, expect, it } from 'vitest';
import { primeAdapter } from '@/content/adapters/prime';

describe('primeAdapter.matches', () => {
  it('handles primevideo.com pages', () => {
    expect(primeAdapter.matches(new URL('https://www.primevideo.com/storefront/home'))).toBe(true);
  });

  it('ignores other sites', () => {
    expect(primeAdapter.matches(new URL('https://www.netflix.com/browse'))).toBe(false);
    expect(primeAdapter.matches(new URL('https://www.primevideo.com.evil.example/'))).toBe(false);
  });
});
