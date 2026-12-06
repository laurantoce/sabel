import { expect, it } from 'vitest';
import type { Garment } from '#lib/garments/types.ts';
import { filterPick, pickCategories, pickable } from './pick.ts';

const g = (id: string, category: string, place: string, extra = {}) =>
  ({ id, name: id, category, subType: null, place, brand: null, ...extra }) as Garment;
const all = [
  g('tee', 'top', 'wardrobe'),
  g('chinos', 'bottom', 'trying', { brand: 'Dockers' }),
  g('slippers', 'shoes', 'home'),
  g('old', 'top', 'gone')
];

it('offers wardrobe and trying pieces, plus any already chosen', () => {
  expect(pickable(all, new Set()).map((x) => x.id)).toEqual(['tee', 'chinos']);
  expect(pickable(all, new Set(['old'])).map((x) => x.id)).toEqual(['tee', 'chinos', 'old']);
});

it('lists the categories on offer in wardrobe order and filters by category and text', () => {
  const offered = pickable(all, new Set());
  expect(pickCategories(offered)).toEqual(['top', 'bottom']);
  const t = (k: string) => k;
  expect(filterPick(offered, 'bottom', '', t).map((x) => x.id)).toEqual(['chinos']);
  expect(filterPick(offered, '', 'dock', t).map((x) => x.id)).toEqual(['chinos']);
  expect(filterPick(offered, 'top', 'dock', t)).toEqual([]);
});
