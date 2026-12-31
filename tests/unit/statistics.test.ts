import { describe, expect, it, vi } from 'vitest';
import { calculateStats, countedSetIds } from '../../src/domain/analysis/matchStats';
import { attack, attackSample, makeGame, point } from '../fixtures/game';
import type { OppAttackEvent, StatEvent } from '../../src/contracts/events';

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

    expect(result.team.attack.value).toBeCloseTo(0.3);
  });

  it('returns correct attack counts and efficiency', async () => {
    // The alerts module imports i18n, which accesses storage on load.
    vi.stubGlobal('localStorage', {
      getItem: () => null,
    });

    try {
      const { effOf } = await import('../../src/application/analysis/alerts');
      const result = effOf(attackSample());

      expect(result.att).toBe(10);
      expect(result.kills).toBe(5);
      expect(result.neg).toBe(2);
      expect(result.eff).toBeCloseTo(0.3);

      // Derived kill rate; no dedicated production API is assumed.
      expect(result.kills / result.att).toBeCloseTo(0.5);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

// QAT-02 T04 and existing report semantics. Negative efficiency is characterized
// as the current net-index calculation; the product naming decision IDS-89 remains open.
describe('set and player statistics boundaries', () => {
  it('preserves unknown denominators and distinguishes zero attempts from zero efficiency', () => {
    const empty = calculateStats(makeGame(), 1);
    expect(empty.team.attack).toMatchObject({ total: 0, value: null });
    expect(empty.team.pass).toMatchObject({ total: 0, value: null });
    const neutral = calculateStats(makeGame([attack('neutral', 'play')]), 1);
    expect(neutral.team.attack).toMatchObject({ total: 1, zero: 1, value: 0 });
    expect(neutral.players.find((p) => p.player.id === 'B')?.attack).toMatchObject({ total: 0, value: null });
  });

  it('aggregates weighted counts across sets while separating legacy grades, player identities and opponent events', () => {
    const legacy = { ...attack('legacy', 'blk'), code: undefined, grade: 'minus' as const };
    const first = [attack('kill', 'kill', 'own'), attack('err', 'err', 'opponent'), legacy];
    const second = Array.from({ length: 6 }, (_, i) => ({
      ...attack(`second-${i}`, i < 4 ? 'kill' : 'play', i < 4 ? 'own' : null, 2),
      playerId: 'B',
    }));
    const opponent: OppAttackEvent = {
      kind: 'oppAttack',
      id: 'opp',
      set: 2,
      slot: 0,
      num: '1',
      cat: 'S',
      rot: 1,
      code: 'kill',
      timestamp: 1000,
    };
    const state = makeGame([
      ...first,
      ...second,
      opponent,
      { ...point('manual', 'opponent', 2), manual: true },
      { ...point('service-error', 'own', 2), reason: 'opp_serve_error' },
    ]);
    expect(calculateStats(state, 1).team.attack).toMatchObject({ total: 3, plus: 1, minus: 2, value: -1 / 3 });
    expect(calculateStats(state, 2).team.attack).toMatchObject({ total: 6, plus: 4, zero: 2, value: 2 / 3 });
    const total = calculateStats(state, null);
    expect(total.team.attack).toMatchObject({ total: 9, plus: 5, minus: 2, zero: 2, value: 1 / 3 });
    expect(total.players.find((p) => p.player.id === 'A')?.attack.total).toBe(3);
    expect(total.players.find((p) => p.player.id === 'B')?.attack.total).toBe(6);
    expect(total.opponent).toMatchObject({ opp_serve_error: 1, other_them: 0 });
  });
});

// IDS-119: positive first reception and the adjacent saved setter credit must both be present.
it('counts only qualified receptions with a real matching setter credit', () => {
  const rally = (id: string, code: StatEvent['code'], credited = true) => {
    const hit = { ...attack(id + '-hit', 'kill'), rallyId: id, playerId: 'B' };
    const pass: StatEvent = {
      ...hit,
      id: id + '-pass',
      skill: 'pass',
      playerId: credited ? 'B' : 'A',
      code,
      grade: 'plus',
      point: null,
    };
    const credit: StatEvent = { ...hit, id: id + '-set', skill: 'set', playerId: 'A' };
    return credited ? [pass, credit, hit] : [pass, hit];
  };
  const state = makeGame([
    ...rally('top', '#'),
    ...rally('good', '+'),
    ...rally('legacy', undefined),
    ...rally('unqualified', '!'),
    ...rally('uncredited', undefined, false),
  ]);
  expect(countedSetIds(state)).toEqual(new Set(['top-set', 'good-set', 'legacy-set']));
});
