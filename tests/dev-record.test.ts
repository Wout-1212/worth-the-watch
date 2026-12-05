import { describe, expect, it } from 'vitest';
import { pageName } from '@/content/dev-record';

describe('pageName', () => {
  it('names a recording after the page, without language prefix or ids', () => {
    expect(pageName('/browse')).toBe('browse');
    expect(pageName('/nl-nl/browse/genre/34399')).toBe('browse-genre');
    expect(pageName('/title/80057281')).toBe('title');
    expect(pageName('/')).toBe('home');
  });
});
