import { describe, expect, it } from 'vitest';
import { AiFormatError } from './client.ts';
import { garmentPatch } from './apply.ts';
import {
  parseGarmentAnalysis,
  parseJsonObject,
  parseOutfitMatch,
  parseSuggestions
} from './parse.ts';

const ids = new Set(['a', 'b', 'c']);

describe('parseSuggestions', () => {
  it('keeps real garments, known season and occasion, and drops thin outfits', () => {
    const raw = JSON.stringify({
      suggestions: [
        {
          title: 'Office',
          garment_ids: ['a', 'b', 'zzz', 'a'],
          reasoning: 'Easy.',
          season: 'autumn',
          occasion: 'work'
        },
        { title: 'Odd', garment_ids: ['a', 'c'], season: 'monsoon', occasion: 'gala' },
        { title: 'Alone', garment_ids: ['a', 'zzz'] },
        'nonsense'
      ]
    });
    expect(parseSuggestions(raw, ids)).toEqual([
      {
        title: 'Office',
        garmentIds: ['a', 'b'],
        reasoning: 'Easy.',
        season: 'autumn',
        occasion: 'work'
      },
      { title: 'Odd', garmentIds: ['a', 'c'], reasoning: '', season: null, occasion: null }
    ]);
  });

  it('reads JSON inside a fence or a sentence, and rejects the rest', () => {
    expect(parseJsonObject('```json\n{"x":1}\n```')).toEqual({ x: 1 });
    expect(parseJsonObject('Sure! {"x":1} Enjoy')).toEqual({ x: 1 });
    expect(() => parseJsonObject('no json')).toThrow(AiFormatError);
    expect(() => parseJsonObject('[1]')).toThrow(AiFormatError);
    expect(() => parseSuggestions('{"suggestions":"x"}', ids)).toThrow(AiFormatError);
  });
});

describe('parseGarmentAnalysis', () => {
  it('reads the fields and nulls the rest', () => {
    const a = parseGarmentAnalysis(
      JSON.stringify({
        name: null,
        category: 'top',
        sub_type: 'hoodie',
        brand: ' Uniqlo ',
        color_name: 'Navy',
        material: [
          { material: 'Cotton', pct: 80 },
          { material: 'elastane', pct: 250 },
          { pct: 1 },
          'x'
        ],
        purchase_price: '19.90',
        notes: ''
      })
    );
    expect(a).toMatchObject({
      name: null,
      subType: 'hoodie',
      brand: 'Uniqlo',
      colorName: 'Navy',
      material: [
        { name: 'cotton', pct: 80 },
        { name: 'elastane', pct: 100 }
      ],
      purchasePrice: 19.9,
      notes: null
    });
    expect(parseGarmentAnalysis('{}').purchasePrice).toBeNull();
  });

  it('turns an answer into form fields', () => {
    const a = parseGarmentAnalysis(
      JSON.stringify({
        name: 'Pink Floyd tee',
        sub_type: 'tee',
        color_name: 'navy',
        material: [{ material: 'tweed', pct: null }]
      })
    );
    const { patch, count } = garmentPatch(a, 'other');
    expect(patch).toMatchObject({
      name: 'Pink Floyd tee',
      category: 'top',
      subType: 't-shirt',
      colorName: 'Navy',
      materials: [{ name: 'other', pct: null }]
    });
    expect(count).toBe(4);
    expect(garmentPatch(parseGarmentAnalysis('{}'), 'other').count).toBe(0);
  });
});

describe('parseOutfitMatch', () => {
  it('keeps only known ids', () => {
    expect(
      parseOutfitMatch(
        '{"matched_garment_ids":["a","x","b"],"unmatched_descriptions":["red scarf",""]}',
        ids
      )
    ).toEqual({ garmentIds: ['a', 'b'], unmatched: ['red scarf'] });
  });
});
