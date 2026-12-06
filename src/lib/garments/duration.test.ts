import { describe, expect, it } from 'vitest';
import { formatDuration } from './duration.ts';

describe('formatDuration', () => {
  it('picks days, months or years', () => {
    expect(formatDuration(3, 'en')).toBe('3 days');
    expect(formatDuration(200, 'en')).toBe('7 months');
    expect(formatDuration(1461, 'en', false)).toBe('4 years');
    expect(formatDuration(913, 'en')).toBe('2.5 years');
  });
});
