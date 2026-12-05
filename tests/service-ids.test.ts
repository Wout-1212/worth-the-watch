import { describe, expect, it } from 'vitest';
import { imdbIdFor } from '@/background/service-ids';

describe('imdbIdFor', () => {
  it('maps Netflix ids (Stranger Things = 80057281) and Disney+ ids', () => {
    expect(imdbIdFor({ service: 'netflix', serviceId: '80057281' })).toBe('tt4574334');
    expect(imdbIdFor({ service: 'disney', serviceId: 'NOT-AN-ID' })).toBeUndefined();
  });

  it('knows nothing for Prime, unknown ids or no id', () => {
    expect(imdbIdFor({ service: 'prime', serviceId: 'x' })).toBeUndefined();
    expect(imdbIdFor({ service: 'netflix', serviceId: '1' })).toBeUndefined();
    expect(imdbIdFor({ service: 'netflix' })).toBeUndefined();
  });
});
