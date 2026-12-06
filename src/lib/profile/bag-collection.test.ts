import { describe, expect, it } from 'vitest';
import { garmentFromRow, type Garment } from '#lib/garments/types.ts';
import { bagBrands, bagStamps, ownedBagBrands } from './bag-collection.ts';

const bag = (brand: string | null, extra: Record<string, unknown> = {}): Garment =>
  garmentFromRow({
    category: 'accessory',
    sub_type: 'bag',
    brand,
    place: 'wardrobe',
    created_at: '2026-01-01T00:00:00Z',
    ...extra
  });

describe('bag collection', () => {
  const bags = [
    bag('Coccinelle', { purchase_date: '2025-06-01' }),
    bag('Coccinelle', { purchase_date: '2024-03-12' }),
    bag('LV'),
    bag('Louis Vuitton'),
    bag('Altro', { place: 'trying' }),
    bag(null)
  ];

  it('groups spellings of a maker and puts brandless bags last', () => {
    expect(bagBrands(bags, 'en').map((b) => b.key)).toEqual([
      'altro',
      'coccinelle',
      'louis vuitton',
      ''
    ]);
  });

  it('stamps only owned brands, with the first purchase and a stable ink', () => {
    expect(ownedBagBrands(bags, 'en').map((b) => b.key)).toEqual(['coccinelle', 'louis vuitton']);
    const [coccinelle, lv] = bagStamps(bags, 'it');
    expect(coccinelle.firstPurchase).toBe('2024-03-12');
    expect(coccinelle.maker?.city).toBe('Sala Baganza');
    expect(lv.maker?.country).toBe('Francia');
    expect(bagStamps(bags, 'it')[0].ink).toBe(coccinelle.ink);
  });

  it('gives an unknown brand a stamp without a maker', () => {
    const [stamp] = bagStamps([bag('Zanellato')], 'en');
    expect(stamp.maker).toBeUndefined();
    expect(stamp.ink).toMatch(/^#/);
  });
});
