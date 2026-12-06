import { describe, expect, it } from 'vitest';
import { garmentFromRow } from './types.ts';

describe('garmentFromRow', () => {
  it('maps a row, parsing materials and tolerating junk', () => {
    const g = garmentFromRow({
      id: 'a',
      name: null,
      category: 'top',
      sub_type: 't-shirt',
      color_name: 'White',
      material: '[{"name":"cotton","pct":100}]',
      place: 'gone',
      gone_how: 'sold',
      favorite: 1,
      created_at: '2026-01-01T00:00:00.000Z'
    });
    expect(g).toMatchObject({
      id: 'a',
      name: '',
      subType: 't-shirt',
      place: 'gone',
      goneHow: 'sold',
      favorite: true,
      material: [{ name: 'cotton', pct: 100 }]
    });
    expect(
      garmentFromRow({ id: 'b', category: 'top', material: 'nope', place: 'x' })
    ).toMatchObject({
      material: [],
      place: 'wardrobe'
    });
  });
});
