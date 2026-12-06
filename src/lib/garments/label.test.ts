import { describe, expect, it } from 'vitest';
import { garmentLabel } from './label.ts';

const translate = (key: string) =>
  ({ 'garmentType.t-shirt': 'T-shirt', 'color.white': 'Bianco', 'category.top': 'Top' })[key] ??
  key;

describe('garmentLabel', () => {
  it('prefers the own name, else describes the piece', () => {
    expect(garmentLabel({ name: ' Concert tee ', subType: 't-shirt' }, translate as never)).toBe(
      'Concert tee'
    );
    expect(
      garmentLabel(
        { name: '', subType: 't-shirt', colorName: 'White', brand: 'Uniqlo' },
        translate as never
      )
    ).toBe('T-shirt · bianco · Uniqlo');
    expect(garmentLabel({ name: '', category: 'top', subType: null }, translate as never)).toBe(
      'Top'
    );
  });
});
