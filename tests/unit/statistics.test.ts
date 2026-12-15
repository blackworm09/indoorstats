import { describe, expect, it, vi } from 'vitest';
import { calculateStats } from '../../src/matchStats';
import { attackSample, makeGame } from '../fixtures/game';

// IDS-41 T04: 5 kills, 2 negative, 3 neutral attempts.
describe('attack statistics', () => {
  it('calculates 30 percent efficiency in the report', () => {
    const result = calculateStats(makeGame(attackSample()), 1);

    expect(result.team.attack).toMatchObject({
      total: 10,
      plus: 5,
      minus: 2,
      zero: 3,
    });

    expect(result.team.attack.value).toBeCloseTo(0.30);
  });

  it('returns correct attack counts and efficiency', async () => {
    // The alerts module imports i18n, which accesses storage on load.
    vi.stubGlobal('localStorage', {
      getItem: () => null,
    });

    try {
      const { effOf } = await import('../../src/alerts');
      const result = effOf(attackSample());

      expect(result.att).toBe(10);
      expect(result.kills).toBe(5);
      expect(result.neg).toBe(2);
      expect(result.eff).toBeCloseTo(0.30);

      // Derived kill rate; no dedicated production API is assumed.
      expect(result.kills / result.att).toBeCloseTo(0.50);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
