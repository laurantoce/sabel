import { expect, test } from 'vitest';
import { parseExport } from './parse';

const hash = 'a'.repeat(64);
const base = () => ({
  format: 'sabel',
  version: 1,
  exportedAt: '2026-12-06T10:00:00.000Z',
  profile: { name: 'A', language: 'it', gender: null, skinTone: null, age: 30 },
  garments: [
    {
      id: 'g1',
      name: null,
      category: 'top',
      color: { hex: '#ffffff', name: null },
      materials: [
        { name: 'cotton', pct: 80 },
        { name: 'wool', pct: null }
      ],
      photo: `${hash}.webp`,
      place: 'wardrobe',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z'
    }
  ],
  outfits: [
    {
      id: 'o1',
      name: 'Look',
      garmentIds: ['g1', 'ghost'],
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z'
    }
  ]
});

test('valid export parses and defaults missing keys to null', () => {
  const d = parseExport(base());
  expect(d.garments[0]).toMatchObject({
    id: 'g1',
    brand: null,
    favorite: false,
    materials: [
      { name: 'cotton', pct: 80 },
      { name: 'wool', pct: null }
    ]
  });
  expect(d.profile.language).toBe('it');
});

test('wrong format and newer version are refused', () => {
  expect(() => parseExport({ ...base(), format: 'other' })).toThrow(/Not a Sabel export/);
  expect(() => parseExport({ ...base(), version: 2 })).toThrow(/newer/);
  expect(() => parseExport('x')).toThrow(/object/);
});

test('bad place and missing category are refused', () => {
  const b = base();
  b.garments[0].place = 'attic';
  expect(() => parseExport(b)).toThrow(/place/);
  const c = base();
  delete (c.garments[0] as Record<string, unknown>).category;
  expect(() => parseExport(c)).toThrow(/category/);
});

test('dangling garmentIds are dropped', () => {
  expect(parseExport(base()).outfits[0].garmentIds).toEqual(['g1']);
});
