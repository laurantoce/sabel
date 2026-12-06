import { describe, expect, it } from 'vitest';
import { garmentFromRow, type Garment } from '#lib/garments/types.ts';
import {
  categoryBreakdown,
  colorUsage,
  materialCounts,
  presetRange,
  spendingByCategory,
  spendingOverTime
} from './stats.ts';

const piece = (extra: Record<string, unknown> = {}): Garment =>
  garmentFromRow({
    id: String(Math.random()),
    category: 'top',
    sub_type: 'sweater',
    color_name: 'Black',
    color_hex: '#1c1917',
    place: 'wardrobe',
    created_at: '2026-01-01T00:00:00Z',
    ...extra
  });
const cotton = JSON.stringify([
  { name: 'cotton', pct: 80 },
  { name: 'wool', pct: 20 }
]);

const garments = [
  piece({ material: cotton }),
  piece({ color_name: 'Navy', color_hex: '#1f2a44', material: cotton }),
  piece({ sub_type: 'jeans', category: 'bottom', material: JSON.stringify([{ name: 'denim' }]) }),
  piece({ place: 'trying' }),
  piece({ place: 'home' }),
  piece({ place: 'gone' })
];

describe('wardrobe stats', () => {
  it('counts only wardrobe and trying pieces, by category with colors', () => {
    expect(categoryBreakdown(garments)).toEqual([
      {
        category: 'top',
        total: 3,
        colors: [
          { colorHex: '#1c1917', colorName: 'Black', count: 2 },
          { colorHex: '#1f2a44', colorName: 'Navy', count: 1 }
        ]
      },
      {
        category: 'bottom',
        total: 1,
        colors: [{ colorHex: '#1c1917', colorName: 'Black', count: 1 }]
      }
    ]);
  });

  it('groups colors, falling back to the hex and skipping pieces without color', () => {
    const list = colorUsage([
      ...garments,
      piece({ color_name: null, color_hex: '#abcdef' }),
      piece({ color_name: null, color_hex: null })
    ]);
    expect(list.map((c) => [c.colorName, c.garmentCount])).toEqual([
      ['Black', 3],
      ['Navy', 1],
      ['#abcdef', 1]
    ]);
  });

  it('counts pieces per material', () => {
    expect(materialCounts(garments)).toEqual([
      { material: 'cotton', count: 2 },
      { material: 'wool', count: 2 },
      { material: 'denim', count: 1 }
    ]);
  });
});

describe('spending', () => {
  const bought = [
    piece({ purchase_date: '2026-03-02', purchase_price: 30 }),
    piece({
      purchase_date: '2026-03-20',
      purchase_price: 20,
      category: 'bottom',
      sub_type: 'jeans'
    }),
    piece({ purchase_date: '2026-05-01', purchase_price: 50 }),
    piece({ purchase_price: 99 })
  ];
  const all = { start: null, end: null };

  it('sums by category and by month, ignoring pieces without a purchase date', () => {
    expect(spendingByCategory(bought, all)).toEqual([
      { category: 'top', totalSpent: 80, garmentCount: 2 },
      { category: 'bottom', totalSpent: 20, garmentCount: 1 }
    ]);
    expect(spendingOverTime(bought, 'month', all)).toEqual([
      { period: '2026-03-01', totalSpent: 50 },
      { period: '2026-05-01', totalSpent: 50 }
    ]);
  });

  it('limits to a date window', () => {
    const range = { start: '2026-03-10', end: '2026-04-30' };
    expect(spendingOverTime(bought, 'day', range)).toEqual([
      { period: '2026-03-20', totalSpent: 20 }
    ]);
  });

  it('builds the preset window ending today', () => {
    expect(presetRange('week', new Date(2026, 11, 6))).toEqual({
      start: '2026-11-29',
      end: '2026-12-06'
    });
    expect(presetRange('all')).toEqual({ start: null, end: null });
  });
});
