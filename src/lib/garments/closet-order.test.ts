import { describe, expect, it } from 'vitest';
import { closetColors, closetSections } from './closet-order.ts';
import { categoryOf, inCategory, inPlace, parsePlace, placeCounts } from './filter.ts';
import { keptDays, pastSections, pastSummary } from './past.ts';
import type { Garment } from './types.ts';

const garment = (
  name: string,
  category: string,
  subType: string | null,
  colorName: string | null
) => ({ id: name, name, category, subType, colorName }) as Garment;

describe('closetSections', () => {
  it('groups by type in category order and sorts each type light to dark', () => {
    const sections = closetSections([
      garment('Boots', 'shoes', 'boots', 'Brown'),
      garment('Black tee', 'top', 't-shirt', 'Black'),
      garment('Shirt', 'top', 'shirt', 'Light Blue'),
      garment('Odd', 'top', null, 'Red'),
      garment('White tee', 'top', 't-shirt', 'White'),
      garment('Plain tee', 'top', 't-shirt', null),
      garment('Jeans', 'bottom', 'jeans', 'Blue'),
      garment('Hoodie', 'outerwear', 'hoodie', 'Grey')
    ]);

    expect(sections.map((s) => s.key)).toEqual([
      't-shirt',
      'shirt',
      'sweatshirt',
      'category:top',
      'jeans',
      'boots'
    ]);
    expect(sections[0].garments.map((g) => g.name)).toEqual([
      'White tee',
      'Black tee',
      'Plain tee'
    ]);
  });
});

describe('closetColors', () => {
  it('lists only the palette colors present, in closet order', () => {
    const colors = closetColors([
      garment('a', 'top', null, 'Black'),
      garment('b', 'top', null, 'Cream'),
      garment('c', 'top', null, 'Black'),
      garment('d', 'top', null, null)
    ]);
    expect(colors.map((c) => c.name)).toEqual(['Cream', 'Black']);
  });
});

describe('past', () => {
  const gone = (name: string, goneOn: string | null) =>
    ({
      id: name,
      name,
      goneOn,
      place: 'gone',
      createdAt: '2020-01-01T00:00:00Z',
      purchaseDate: null
    }) as Garment;

  it('groups by year left, newest first, undated last', () => {
    const sections = pastSections([
      gone('a', '2025-03-01'),
      gone('b', null),
      gone('c', '2026-01-10'),
      gone('d', '2026-05-02')
    ]);
    expect(sections.map((s) => s.year)).toEqual([2026, 2025, null]);
    expect(sections[0].garments.map((g) => g.name)).toEqual(['d', 'c']);
  });

  it('counts the days a piece was kept', () => {
    expect(keptDays(gone('a', '2021-01-01'))).toBe(366);
    expect(keptDays(gone('b', null))).toBeNull();
  });

  it('summarizes count, average and this year', () => {
    const s = pastSummary(
      [gone('a', '2021-01-01'), gone('b', '2026-01-01'), gone('c', null)],
      new Date('2026-06-01')
    );
    expect(s.count).toBe(3);
    expect(s.thisYear).toBe(1);
    expect(s.averageDays).toBeGreaterThan(366);
  });
});

describe('filter', () => {
  const g = (
    name: string,
    place: string,
    brand: string | null,
    subType: string | null,
    category = 'top'
  ) => ({ id: name, name, place, brand, subType, category }) as Garment;

  it('uses the type to decide the category', () => {
    expect(categoryOf(g('h', 'wardrobe', null, 'hoodie', 'outerwear'))).toBe('top');
    expect(inCategory([g('a', 'wardrobe', null, 'jeans', 'top')], 'bottom')).toHaveLength(1);
  });

  it('filters by place and brand, ignoring case', () => {
    const all = [
      g('a', 'wardrobe', 'Uniqlo', null),
      g('b', 'wardrobe', 'Zara', null),
      g('c', 'home', 'uniqlo', null)
    ];
    expect(inPlace(all, 'wardrobe', ' uniqlo ').map((x) => x.name)).toEqual(['a']);
    expect(inPlace(all, 'home', null).map((x) => x.name)).toEqual(['c']);
  });

  it('lists the places that hold something and falls back to the wardrobe', () => {
    const all = [g('a', 'wardrobe', null, null), g('c', 'gone', null, null)];
    expect(placeCounts(all, 'wardrobe')).toEqual([
      { place: 'wardrobe', count: 1 },
      { place: 'gone', count: 1 }
    ]);
    expect(placeCounts([], 'home').map((p) => p.place)).toEqual(['wardrobe', 'home']);
    expect(parsePlace('nope')).toBe('wardrobe');
    expect(parsePlace('home')).toBe('home');
  });
});
