import { describe, expect, it } from 'vitest';
import { garmentFromRow, type Garment } from '#lib/garments/types.ts';
import { brandStats } from './brands.ts';

const piece = (brand: string | null, extra: Record<string, unknown> = {}): Garment =>
  garmentFromRow({
    category: 'top',
    brand,
    place: 'wardrobe',
    created_at: '2020-01-01T00:00:00Z',
    ...extra
  });

describe('brandStats', () => {
  it('merges spellings, counts kept pieces and spend, and how long gone ones lasted', () => {
    const stats = brandStats([
      piece('Uniqlo', { purchase_price: 20 }),
      piece('uniqlo ', { place: 'home', purchase_price: 15 }),
      piece('Uniqlo', { place: 'gone', gone_on: '2021-01-01' }),
      piece('Zara', { place: 'gone', gone_on: '2020-07-01' }),
      piece('Zara', { place: 'trying' }),
      piece('COS'),
      piece(null)
    ]);

    expect(stats.map((s) => [s.name, s.owned, s.spent, s.gone])).toEqual([
      ['Uniqlo', 2, 35, 1],
      ['COS', 1, 0, 0],
      ['Zara', 0, 0, 1]
    ]);
    expect(stats[0].averageKeptDays).toBe(366);
  });
});
