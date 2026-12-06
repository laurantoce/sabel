import { describe, expect, it } from 'vitest';
import type { Garment } from '#lib/garments/types.ts';
import { isoDate, outfitPhotoPrompt, stylistPrompt } from './prompts.ts';

const garment = (id: string, extra: Partial<Garment> = {}): Garment => ({
  id,
  name: '',
  category: 'top',
  subType: 't-shirt',
  colorHex: null,
  colorName: 'White',
  brand: 'Uniqlo',
  purchaseDate: null,
  purchasePrice: null,
  imagePath: null,
  sourceUrl: null,
  notes: null,
  occasion: null,
  material: [{ name: 'cotton', pct: 100 }],
  place: 'wardrobe',
  goneOn: null,
  goneHow: null,
  favorite: false,
  createdAt: '',
  ...extra
});

const wearer = { age: 30, gender: 'female', skinTone: '4' };

describe('stylistPrompt', () => {
  const prompt = stylistPrompt(
    'a smart evening',
    [
      garment('a'),
      garment('b', { place: 'trying' }),
      garment('c', { place: 'home' }),
      garment('d', { place: 'gone' })
    ],
    wearer,
    new Date(2026, 11, 6)
  );

  it('carries the question, today and the wearer profile', () => {
    expect(prompt).toContain('for: request=a smart evening.');
    expect(prompt).toContain('Today is 2026-12-06.');
    expect(prompt).toContain('Wearer profile: age=30, gender=female, skin tone=4.');
    expect(prompt).toContain('"season": "<one of: spring, summer, autumn, winter, all_season>"');
  });

  it('lists only worn and tried-on pieces, marking the unbought', () => {
    const list = JSON.parse(prompt.slice(prompt.indexOf('Sabel garments:\n') + 16));
    expect(list.map((g: { id: string }) => g.id)).toEqual(['a', 'b']);
    expect(list[0]).toMatchObject({ owned: true, material: [{ material: 'cotton', pct: 100 }] });
    expect(list[1].owned).toBe(false);
  });

  it('has no profile line without a profile, and asks for any occasion without a question', () => {
    const bare = stylistPrompt(
      ' ',
      [garment('a')],
      { age: null, gender: null, skinTone: null },
      new Date()
    );
    expect(bare).toContain('for: any occasion.');
    expect(bare).not.toContain('Wearer profile');
  });
});

describe('other prompts', () => {
  it('formats a local date', () => {
    expect(isoDate(new Date(2026, 0, 5))).toBe('2026-01-05');
  });

  it('lists garments for matching an outfit photo', () => {
    const p = outfitPhotoPrompt([garment('a'), garment('x', { place: 'gone' })]);
    expect(p).toContain('"id": "a"');
    expect(p).not.toContain('"x"');
  });
});
