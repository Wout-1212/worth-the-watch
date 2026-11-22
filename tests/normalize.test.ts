import { describe, expect, it } from 'vitest';
import { normalizeTitle } from '@/shared/normalize';

describe('normalizeTitle', () => {
  it.each([
    ['Amélie', 'amelie'],
    ['AMELIE!', 'amelie'],
    ['Fast & Furious', 'fast and furious'],
    ["Schindler's List", 'schindlers list'],
    ['Schindler’s List', 'schindlers list'],
    ['Spider-Man: No Way Home', 'spider man no way home'],
    ['  The   Office  (US) ', 'the office us'],
    ['WALL·E', 'wall e'],
    ['Pokémon', 'pokemon'],
    ['1917', '1917'],
  ])('%s -> %s', (input, expected) => {
    expect(normalizeTitle(input)).toBe(expected);
  });

  it('keeps letters from other scripts, in composed form', () => {
    expect(normalizeTitle('오징어 게임')).toBe('오징어 게임');
    expect(normalizeTitle('Кин-дза-дза!')).toBe('кин дза дза');
  });

  it('keeps Japanese voicing marks (they change the word)', () => {
    expect(normalizeTitle('ガンダム')).toBe('ガンダム');
    expect(normalizeTitle('ガンダム')).not.toBe(normalizeTitle('カンタム'));
  });

  it('returns an empty string for punctuation only', () => {
    expect(normalizeTitle('?!')).toBe('');
  });
});
