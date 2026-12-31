import { describe, expect, it } from 'vitest';
import {
  getSetLimit,
  isSetWon,
  pointWinner,
  SETS_TO_WIN,
  scoreForSet,
  suggestedServer,
} from '../../src/domain/match/scoring';
import { courtState, pointLog } from '../../src/domain/lineup/court';
import { emptyOppLineup, oppCourt } from '../../src/domain/lineup/opponentCourt';
import { pointWinner as distributionPointWinner, terminalPoints } from '../../src/domain/analysis/pointDistribution';
import type { MatchEvent } from '../../src/contracts/events';
import type { TeamSide } from '../../src/contracts/lineup';
import { attack, makeGame, point } from '../fixtures/game';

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
  ] as const)('%i:%i in set %i: won = %s', (own, opponent, set, won) => {
    expect(isSetWon({ own, opponent }, set)).toBe(won);
  });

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

describe('IDS-172 C6a point winner contract', () => {
  it('uses only the stored winner for all nine event kinds without mutation', () => {
    const meta = { id: 'side', set: 1, timestamp: 1000 };
    const cases: [MatchEvent, TeamSide | null][] = [
      [point('own', 'own'), 'own'],
      [point('opp', 'opponent'), 'opponent'],
      [attack('own-stat', 'play', 'own'), 'own'],
      [attack('opp-stat', 'kill', 'opponent'), 'opponent'],
      [attack('no-point', 'kill'), null],
      [attack('no-point-error', 'err'), null],
      [{ ...point('reason', 'own'), reason: 'opp_ace' }, 'own'],
      [{ ...meta, kind: 'sub', inId: 'B', outId: 'A', counts: true }, null],
      [{ ...meta, kind: 'rotate', delta: 1 }, null],
      [{ ...meta, kind: 'timeout', team: 'own' }, null],
      [{ ...meta, kind: 'oppAttack', slot: 0, num: '1', cat: 'S', rot: 1, code: 'kill' }, null],
      [{ ...meta, kind: 'oppSub', slot: 0, num: '7', role: 'S' }, null],
      [{ ...meta, kind: 'oppRotate', delta: 1 }, null],
      [{ ...meta, kind: 'oppLibero', libero: { mode: 'none', rec: '', def: '', replaces: [] } }, null],
    ];
    expect(distributionPointWinner).toBe(pointWinner);
    for (const [event, winner] of cases) {
      const before = JSON.stringify(event);
      expect(pointWinner(Object.freeze(event))).toBe(winner);
      expect(JSON.stringify(event)).toBe(before);
    }
  });

  it('preserves undefined for malformed legacy winners, not a valid input contract', () => {
    const { team: _team, ...missingTeam } = point('missing-team', 'own');
    const { point: _point, ...missingPoint } = attack('missing-point', 'kill', 'own');
    expect(pointWinner(missingTeam as MatchEvent)).toBeUndefined();
    expect(pointWinner(missingPoint as MatchEvent)).toBeUndefined();
  });

  it('keeps suggested server semantics for the recorded final rally event', () => {
    const serve = { ...attack('serve', 'kill'), skill: 'serve', code: '+', rallyId: 'r' } as const;
    const own = { ...point('own', 'own'), rallyId: 'r' };
    const opponent = { ...point('opp', 'opponent'), rallyId: 'r' };
    expect(suggestedServer([], 1)).toBeNull();
    expect(suggestedServer([serve, own], 1)).toBe('A');
    const laterSet = [
      { ...serve, id: 'later-serve', rallyId: 'later', set: 2, playerId: 'B' },
      { ...own, id: 'later-point', rallyId: 'later', set: 2 },
    ];
    expect(suggestedServer([serve, own, ...laterSet], 1)).toBe('A');
    expect(suggestedServer([serve, own, ...laterSet], 2)).toBe('B');
    expect(suggestedServer([serve, opponent], 1)).toBeNull();
    expect(suggestedServer([own], 1)).toBeNull();
    expect(suggestedServer([serve, point('legacy', 'own')], 1)).toBeNull();
    expect(suggestedServer([serve, own, attack('trailing', 'play')], 1)).toBe('A');
    expect(suggestedServer([serve, own, { ...attack('trailing-rally', 'play'), rallyId: 'r' }], 1)).toBeNull();
  });

  it('keeps raw score and replay order distinct from terminal rally deduplication', () => {
    const events = [
      { ...point('set-two', 'opponent', 2), rallyId: 'same', reason: 'opp_ace' as const },
      { ...point('first', 'own'), rallyId: 'same' },
      { ...attack('duplicate', 'kill', 'own'), rallyId: 'same' },
      point('legacy', 'opponent'),
    ];
    const state = makeGame(events);
    state.lineups[2] = { ...state.lineups[1], firstServe: 'own' };
    expect(scoreForSet(events, 1)).toEqual({ own: 2, opponent: 1 });
    expect(scoreForSet(events, 2)).toEqual({ own: 0, opponent: 1 });
    expect(pointLog(state)).toEqual([
      { set: 2, rotation: 1, serving: 'own', winner: 'opponent' },
      { set: 1, rotation: 1, serving: 'opponent', winner: 'own' },
      { set: 1, rotation: 6, serving: 'own', winner: 'own' },
      { set: 1, rotation: 6, serving: 'own', winner: 'opponent' },
    ]);
    expect(courtState(state, 1)).toMatchObject({
      positions: ['B', 'C', 'D', 'E', 'F', 'A'],
      rotation: 6,
      serving: 'opponent',
    });
    const result = terminalPoints(events, null);
    expect([...result.points]).toEqual([
      [3, { index: 3, winner: 'opponent', cause: undefined }],
      [0, { index: 0, winner: 'opponent', cause: 'ace' }],
      [1, { index: 1, winner: 'own', cause: 'attack' }],
    ]);
    expect(result.conflicts).toBe(0);
    expect([...result.winnerConflicts]).toEqual([]);
  });

  it('keeps conflicting winners separate from conflicting causes', () => {
    const events = [
      { ...point('a', 'own'), rallyId: 'opposing' },
      { ...point('b', 'opponent'), rallyId: 'opposing' },
      { ...attack('kill', 'kill', 'own'), rallyId: 'mixed' },
      { ...attack('ace', 'kill', 'own'), skill: 'serve', code: '#' as const, rallyId: 'mixed' } as const,
    ];
    const result = terminalPoints(events, 1);
    expect([...result.points]).toEqual([[2, { index: 2, winner: 'own', cause: undefined }]]);
    expect(result.conflicts).toBe(2);
    expect([...result.winnerConflicts]).toEqual([0]);
  });

  it('keeps opponent serving and rotation across the capture boundary', () => {
    const state = makeGame([point('anchor', 'own'), attack('non-point', 'kill'), point('side-out', 'opponent')]);
    state.oppLineups = { 1: { ...emptyOppLineup(), capture: { kind: 'current', afterEventId: 'anchor', at: 1000 } } };
    expect(oppCourt(state, 1, 2)).toMatchObject({
      has: true,
      posSlot: [0, 1, 2, 3, 4, 5],
      serving: 'own',
      rotation: 1,
    });
    expect(oppCourt(state, 1)).toMatchObject({
      has: true,
      posSlot: [1, 2, 3, 4, 5, 0],
      serving: 'opponent',
      rotation: 6,
    });
  });
});
