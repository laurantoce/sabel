import { describe, expect, it } from 'vitest';
import { initials, parseAge } from './profile.ts';

describe('profile', () => {
  it('takes up to two initials', () => {
    expect(initials('ada lovelace byron')).toBe('AL');
    expect(initials('Ada')).toBe('A');
    expect(initials('')).toBe('?');
  });

  it('reads an age, empty as none and nonsense as invalid', () => {
    expect(parseAge('')).toBeNull();
    expect(parseAge(' 30 ')).toBe(30);
    expect(parseAge('151')).toBeUndefined();
    expect(parseAge('-1')).toBeUndefined();
    expect(parseAge('3.5')).toBeUndefined();
  });
});
