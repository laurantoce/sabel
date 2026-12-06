import { describe, expect, it } from 'vitest';
import { bagBrandKey, bagMaker, isBag } from './bags.ts';

describe('bags', () => {
  it('recognizes bags by type, in either language', () => {
    expect(isBag({ subType: 'bag' })).toBe(true);
    expect(isBag({ subType: 'Borsa a mano' })).toBe(true);
    expect(isBag({ subType: 'crossbody bag' })).toBe(true);
    expect(isBag({ subType: 'belt' })).toBe(false);
    expect(isBag({ subType: null })).toBe(false);
  });

  it('matches a maker through aliases and curly apostrophes', () => {
    expect(bagBrandKey('LV')).toBe('louis vuitton');
    expect(bagBrandKey('Tod’s')).toBe("tod's");
    expect(bagMaker(bagBrandKey('Hermes'), 'it')).toMatchObject({
      city: 'Parigi',
      country: 'Francia',
      year: 1837
    });
    expect(bagMaker(bagBrandKey('Valentino'), 'en')).toBeUndefined();
  });
});
