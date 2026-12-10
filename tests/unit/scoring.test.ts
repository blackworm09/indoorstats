import { describe, expect, it } from 'vitest';
import {
  getSetLimit,
  isSetWon,
  SETS_TO_WIN,
  scoreForSet,
} from '../../src/utils';
import { attack, point } from '../fixtures/game';

// IDS-41 T01-T02: approved scoring rules.
describe('set and match scoring', () => {
  it.each([1, 2, 3, 4])('set %i has a 25-point target', (set) => {
    expect(getSetLimit(set)).toBe(25);
  });

  it('the fifth set has a 15-point target', () => {
    expect(getSetLimit(5)).toBe(15);
  });

  it.each([
    [24, 24, 1, false],
    [25, 23, 1, true],
    [25, 24, 1, false],
    [26, 24, 1, true],
    [23, 25, 1, true],
    [14, 14, 5, false],
    [15, 13, 5, true],
    [15, 14, 5, false],
    [16, 14, 5, true],
    [14, 16, 5, true],
  ] as const)(
    '%i:%i in set %i: won = %s',
    (own, opponent, set, won) => {
      expect(isSetWon({ own, opponent }, set)).toBe(won);
    },
  );

  it('requires three set wins', () => {
    expect(SETS_TO_WIN).toBe(3);
  });

  it('counts explicit points and scoring actions in the selected set', () => {
    const events = [
      point('p1', 'own'),
      attack('a1', 'kill', 'own'),
      point('p2', 'opponent'),
      attack('a2', 'play'),
      point('p3', 'opponent', 2),
    ];

    expect(scoreForSet(events, 1)).toEqual({
      own: 2,
      opponent: 1,
    });

    expect(scoreForSet(events, 2)).toEqual({
      own: 0,
      opponent: 1,
    });
  });
});
