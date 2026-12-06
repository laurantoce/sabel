import { describe, expect, it } from 'vitest';
import { materialLabel, placeLabel, subtitle, tagTitle } from './detail.ts';
import { garmentFromRow } from './types.ts';

const words: Record<string, string> = {
  'garmentType.coat': 'Coat',
  'category.top': 'Tops',
  'place.home': 'home',
  'past.left': 'left',
  'goneHow.sold': 'sold',
  'material.wool': 'Wool'
};
const translate = (key: string) => words[key] ?? key;
const piece = (extra: Record<string, unknown> = {}) =>
  garmentFromRow({ id: '1', category: 'top', created_at: '2026-01-01', ...extra });

describe('garment detail label', () => {
  it('leads with the own name, else the brand, else the type, else the category', () => {
    expect(
      tagTitle(piece({ name: 'Rain coat', brand: 'COS', sub_type: 'coat' }), translate as never)
    ).toBe('Rain coat');
    expect(tagTitle(piece({ brand: 'COS', sub_type: 'coat' }), translate as never)).toBe('COS');
    expect(tagTitle(piece({ sub_type: 'coat' }), translate as never)).toBe('Coat');
    expect(tagTitle(piece({ sub_type: 'cape' }), translate as never)).toBe('cape');
    expect(tagTitle(piece(), translate as never)).toBe('Tops');
  });

  it('shows the brand under the title only when the title is the own name', () => {
    expect(subtitle(piece({ name: 'Rain coat', brand: 'COS' }), translate as never, 'en')).toBe(
      'COS'
    );
    expect(subtitle(piece({ brand: 'COS' }), translate as never, 'en')).toBe('');
    expect(subtitle(piece({ place: 'home', brand: 'COS' }), translate as never, 'en')).toBe('home');
  });

  it('says when and how a gone piece left', () => {
    const gone = piece({ place: 'gone', gone_on: '2026-03-31', gone_how: 'sold' });
    expect(placeLabel(gone, translate as never, 'en')).toBe('left March 2026 · sold');
    expect(placeLabel(piece({ place: 'gone' }), translate as never, 'en')).toBe('left');
    expect(placeLabel(piece(), translate as never, 'en')).toBe('');
  });

  it('keeps a material without a translation as typed', () => {
    expect(materialLabel('wool', translate as never)).toBe('Wool');
    expect(materialLabel('Boucle', translate as never)).toBe('Boucle');
  });
});
