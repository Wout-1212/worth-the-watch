import { describe, expect, it } from 'vitest';
import { netflixAdapter } from '@/content/adapters/netflix';

describe('netflixAdapter.matches', () => {
  it('handles netflix.com pages', () => {
    expect(netflixAdapter.matches(new URL('https://www.netflix.com/browse'))).toBe(true);
  });

  it('ignores other sites', () => {
    expect(netflixAdapter.matches(new URL('https://www.primevideo.com/'))).toBe(false);
    expect(netflixAdapter.matches(new URL('https://netflix.com.evil.example/'))).toBe(false);
  });
});
