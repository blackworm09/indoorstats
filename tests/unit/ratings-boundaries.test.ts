import { describe, expect, it } from 'vitest';
import { gradeFor, THEIR_PASS_TO_SERVE } from '../../src/domain/ratings/ratings';
import type { Grade, RatingCode } from '../../src/contracts/events';

// IDS-156 R1a: characterize the existing coarse grades across all rating codes.
const grades: [code: RatingCode, serve: Grade, pass: Grade, attackOrSet: Grade][] = [
  ['=', 'minus', 'minus', 'zero'],
  ['/', 'zero', 'minus', 'zero'],
  ['-', 'zero', 'zero', 'zero'],
  ['!', 'zero', 'zero', 'zero'],
  ['+', 'zero', 'plus', 'zero'],
  ['#', 'plus', 'plus', 'zero'],
  ['err', 'zero', 'zero', 'minus'],
  ['blk', 'zero', 'zero', 'minus'],
  ['play', 'zero', 'zero', 'zero'],
  ['rec', 'zero', 'zero', 'zero'],
  ['kill', 'zero', 'zero', 'plus'],
];

describe('rating boundaries', () => {
  it('preserves the serve code for every opponent reception rating', () => {
    expect(THEIR_PASS_TO_SERVE).toEqual({ '=': '#', '/': '/', '-': '+', '!': '!', '+': '-', '#': '-' });
  });

  it.each(grades)('preserves the coarse grade for %s across skills', (code, serve, pass, attackOrSet) => {
    expect(gradeFor('serve', code)).toBe(serve);
    expect(gradeFor('pass', code)).toBe(pass);
    expect(gradeFor('attack', code)).toBe(attackOrSet);
    expect(gradeFor('set', code)).toBe(attackOrSet);
  });
});
