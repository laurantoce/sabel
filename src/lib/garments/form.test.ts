import { describe, expect, it } from 'vitest';
import {
  emptyForm,
  materialOptions,
  materialSummary,
  parsePct,
  pctTotal,
  setPct,
  toggleMaterial,
  toInput
} from './form.ts';

describe('garment form logic', () => {
  it('starts without a color and never in the past', () => {
    expect(emptyForm().colorHex).toBe('');
    expect(emptyForm('gone').place).toBe('wardrobe');
    expect(emptyForm('trying').place).toBe('trying');
  });

  it('turns typed values into a row', () => {
    const v = {
      ...emptyForm(),
      name: ' Coat ',
      subType: 'coat',
      category: 'outerwear',
      purchasePrice: '12.5',
      brand: '  '
    };
    expect(toInput(v, null, false)).toMatchObject({
      name: 'Coat',
      brand: null,
      purchasePrice: 12.5,
      colorHex: null,
      place: 'wardrobe',
      imagePath: null
    });
    expect(toInput({ ...v, purchasePrice: '' }, 'a.webp', true)).toMatchObject({
      purchasePrice: null,
      imagePath: 'a.webp',
      place: undefined
    });
  });

  it('toggles materials and edits percentages', () => {
    let list = toggleMaterial([], 'wool');
    list = toggleMaterial(list, 'cotton');
    list = setPct(setPct(list, 'wool', '80'), 'cotton', '20.4');
    expect(list).toEqual([
      { name: 'wool', pct: 80 },
      { name: 'cotton', pct: 20 }
    ]);
    expect(pctTotal(list)).toBe(100);
    expect(toggleMaterial(list, 'wool')).toEqual([{ name: 'cotton', pct: 20 }]);
    expect(materialSummary(list, (n) => n.toUpperCase())).toBe('WOOL 80%, COTTON 20%');
    expect(materialSummary([{ name: 'silk', pct: null }], (n) => n)).toBe('silk');
  });

  it('keeps percentages in range', () => {
    expect(parsePct('150')).toBe(100);
    expect(parsePct('-3')).toBe(0);
    expect(parsePct('')).toBeNull();
    expect(parsePct('abc')).toBeNull();
  });

  it('offers unlisted materials already on the piece', () => {
    expect(materialOptions([{ name: 'tweed', pct: null }])).toContain('tweed');
    expect(materialOptions([{ name: 'wool', pct: null }]).filter((m) => m === 'wool')).toHaveLength(
      1
    );
  });
});
