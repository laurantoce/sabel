import { describe, expect, it } from 'vitest';
import { garmentFromRow, type Garment } from '#lib/garments/types.ts';
import { outfitCounts, wardrobeUsage } from './usage.ts';

const garment = (id: string, extra: Record<string, unknown> = {}): Garment =>
  garmentFromRow({
    id,
    category: 'top',
    sub_type: 'sweater',
    color_name: 'Black',
    place: 'wardrobe',
    created_at: `2026-0${id}-01T00:00:00Z`,
    ...extra
  });

const links = (...rows: [string, string][]) => rows.map(([, garment_id]) => ({ garment_id }));

describe('wardrobeUsage', () => {
  it('counts owned, styled pieces and ranks them by outfits', () => {
    const usage = wardrobeUsage(
      [
        garment('1'),
        garment('2'),
        garment('3', { color_name: 'Navy', purchase_date: '2020-05-01' }),
        garment('4', { place: 'trying' }),
        garment('5', { category: 'underwear', sub_type: 'socks' })
      ],
      outfitCounts(links(['a', '1'], ['a', '2'], ['b', '2'], ['b', '4']))
    );

    expect(usage.total).toBe(3);
    expect(usage.used).toBe(2);
    expect(usage.unused.map((g) => g.id)).toEqual(['3']);
    expect(usage.versatile.map((v) => [v.garment.id, v.count])).toEqual([
      ['2', 2],
      ['1', 1]
    ]);
    expect(usage.duplicates.map((d) => d.pieces.map((g) => g.id))).toEqual([['1', '2']]);
  });

  it('lists the longest owned unused piece first and ignores pieces without a color', () => {
    const usage = wardrobeUsage(
      [
        garment('1', { color_name: null }),
        garment('2', { color_name: null }),
        garment('3', { purchase_date: '2020-05-01' })
      ],
      new Map()
    );

    expect(usage.unused.map((g) => g.id)).toEqual(['3', '1', '2']);
    expect(usage.duplicates).toEqual([]);
  });

  it('works with no outfits at all', () => {
    const usage = wardrobeUsage([garment('1')], outfitCounts([]));
    expect(usage).toMatchObject({ total: 1, used: 0, versatile: [] });
  });
});
