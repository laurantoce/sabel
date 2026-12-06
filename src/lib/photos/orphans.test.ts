import { expect, test } from 'vitest';
import { orphans } from './orphans.ts';

test('only files no row names are orphans; a shared file counts once', () => {
  const files = ['a.webp', 'b.webp', 'c.webp'];
  expect(orphans(files, ['a.webp', 'a.webp', null, undefined])).toEqual(['b.webp', 'c.webp']);
  expect(orphans(files, [])).toEqual(files);
  expect(orphans([], ['a.webp'])).toEqual([]);
});
