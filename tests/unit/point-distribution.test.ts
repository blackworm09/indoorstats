import { describe, expect, it } from 'vitest';
import { pointDistribution } from '../../src/domain/analysis/pointDistribution';
import type { StatEvent } from '../../src/contracts/events';
import { attack, makeGame, point } from '../fixtures/game';

describe('shared point distribution (IDS-119 RV-B02)', () => {
  it('counts only awarded points, keeps unknown causes separate, and applies the same set scope to both sides', () => {
    const state = makeGame([
      attack('not-a-point', 'kill'),
      attack('own-kill-1', 'kill', 'own'),
      { ...attack('own-kill-2', 'kill', 'own'), code: undefined },
      attack('own-kill-3', 'kill', 'own'),
      { ...attack('own-ace', 'kill', 'own'), skill: 'serve', code: '#' },
      { ...point('their-service-error', 'own'), reason: 'opp_serve_error' },
      { ...point('their-kill-1', 'opponent'), reason: 'opp_attack_point' },
      { ...point('their-kill-2', 'opponent'), reason: 'opp_attack_point' },
      point('unknown', 'opponent'),
      { ...point('their-other-fault', 'own', 2), reason: 'other' },
      { ...attack('legacy-negative', 'err', 'opponent', 2), code: undefined },
    ]);
    state.setHistory = [{ own: 5, opponent: 3 }];
    const first = pointDistribution(state, 1);
    expect(first).toEqual({
      rows: [
        ['Kills', 3, 2],
        ['Aces', 1, 0],
        ['Blocks', 0, 0],
        ['Attack errors', 0, 0],
        ['Service errors', 1, 0],
        ['Other faults', 0, 0],
      ],
      totals: { own: 5, opponent: 3 },
      unknown: { own: 0, opponent: 1 },
      conflicts: 0,
      scoreMatches: true,
    });
    expect(pointDistribution(state, 2)).toMatchObject({
      totals: { own: 1, opponent: 1 },
      unknown: { own: 0, opponent: 1 },
      scoreMatches: true,
    });
    const match = pointDistribution(JSON.parse(JSON.stringify(state)), null);
    expect(match.rows.at(-1)).toEqual(['Other faults', 1, 0]);
    expect(match.totals).toEqual({ own: 6, opponent: 4 });
    expect(match.unknown).toEqual({ own: 0, opponent: 2 });
  });

  it('uses the known cause of compatible duplicates and reports incompatible causes and winners', () => {
    const ace: StatEvent = { ...attack('ace', 'kill', 'own'), skill: 'serve', code: '#', rallyId: 'mixed' };
    const state = makeGame([
      { ...point('compatible', 'own'), rallyId: 'same' },
      { ...attack('good', 'kill', 'own'), rallyId: 'same' },
      { ...attack('kill', 'kill', 'own'), rallyId: 'mixed' },
      ace,
      { ...point('a', 'own'), rallyId: 'opposing' },
      { ...point('b', 'opponent'), rallyId: 'opposing' },
      { ...point('set-two-same-id', 'opponent', 2), rallyId: 'same', reason: 'opp_ace' },
    ]);
    const result = pointDistribution(state, null);
    expect(result).toMatchObject({
      totals: { own: 2, opponent: 1 },
      unknown: { own: 1, opponent: 0 },
      conflicts: 2,
      scoreMatches: false,
    });
    expect(result.rows.slice(0, 2)).toEqual([
      ['Kills', 1, 0],
      ['Aces', 0, 1],
    ]);
    expect(
      result.rows.reduce((total, [, own, opponent]) => total + own + opponent, 0) +
        result.unknown.own +
        result.unknown.opponent,
    ).toBe(result.totals.own + result.totals.opponent);
    expect(pointDistribution(state, 2).scoreMatches).toBe(true);
  });
});
