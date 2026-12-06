import { expect, it } from 'vitest';
import { layOrder, layoutFor, SPOTS } from './flat-lay.ts';

it('lays outer layers first and accessories last, keeping the order of equals', () => {
  const sorted = layOrder([
    { id: 'a', category: 'shoes' },
    { id: 'b', category: 'top' },
    { id: 'c', category: 'other' },
    { id: 'd', category: 'outerwear' },
    { id: 'e', category: 'top' }
  ]);
  expect(sorted.map((p) => p.id)).toEqual(['d', 'b', 'e', 'a', 'c']);
});

it('overlaps only cut-outs, up to five pieces', () => {
  expect(layoutFor(3, true)).toBe(SPOTS[3]);
  expect(layoutFor(3, false)).toBeUndefined();
  expect(layoutFor(6, true)).toBeUndefined();
  expect(layoutFor(0, true)).toBeUndefined();
});
