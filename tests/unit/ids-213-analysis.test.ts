import { catRole, isScouted, lowSample } from '../../src/domain/analysis/analysisRules';
import { describe, expect, it } from 'vitest';
import { courtState } from '../../src/domain/lineup/court';
import { firstBallSideOut, opponentFirstBallSideOut } from '../../src/domain/analysis/firstBall';
import {
  opponentAttackRows,
  opponentRotationRows,
  opponentServeRows,
  pressureByServer,
} from '../../src/domain/analysis/opponentReport';
import {
  evenSetterChance,
  type FirstBallSet,
  hitterShares,
  nextSetHint,
  opponentFirstBallSets,
  ownFirstBallSets,
} from '../../src/domain/analysis/setDistribution';
import { freshRally, type RallyAction, transitionRally } from '../../src/domain/rally/rallyEngine';
import { pointWinner } from '../../src/domain/match/scoring';
import type { AttackCode, MatchEvent, OppAttackEvent, ScaleCode, StatEvent } from '../../src/contracts/events';
import type { GameState } from '../../src/contracts/match';
import { attack, makeGame, point } from '../fixtures/game';

// Synthetic data. Expected values are worked out by hand from the approved rules (IDS-213), not from the app.
let id = 0;
const next = () => `e${id++}`;
const inRally = <T extends MatchEvent>(rallyId: string, event: T): T => ({ ...event, rallyId });
const pass = (rallyId: string, code: ScaleCode, set = 1): StatEvent => ({
  ...attack(next(), 'play', null, set),
  rallyId,
  skill: 'pass',
  code,
  grade: 'zero',
});
const hit = (rallyId: string, code: AttackCode, playerId = 'B', rot = 1, set = 1): StatEvent => ({
  ...attack(next(), code, code === 'kill' ? 'own' : code === 'play' ? null : 'opponent', set),
  rallyId,
  playerId,
  rot,
});
const serve = (rallyId: string, oppPass: ScaleCode | null, code: ScaleCode, playerId = 'A'): StatEvent => ({
  ...attack(next(), 'play'),
  rallyId,
  playerId,
  skill: 'serve',
  code,
  grade: 'zero',
  ...(oppPass ? { oppPass } : {}),
});
const theirHit = (
  rallyId: string,
  num: string,
  code: AttackCode,
  passed: ScaleCode | null,
  rot = 1,
  set = 1,
): OppAttackEvent => ({
  kind: 'oppAttack',
  id: next(),
  rallyId,
  set,
  slot: 0,
  num,
  cat: 'OH',
  rot,
  code,
  pass: passed,
  timestamp: 1000,
});
const theirSets = (counts: Record<string, number>, quality: FirstBallSet['quality'] = 'good', rotation = 1) =>
  Object.entries(counts).flatMap(([hitter, n]) =>
    Array.from({ length: n }, (): FirstBallSet => ({ id: hitter, rotation, quality, cat: null })),
  );

describe('first-ball side-out', () => {
  it('counts first-attack kills per serve in play, aces included and serve errors excluded', () => {
    const state = makeGame([
      pass('r1', '+'),
      hit('r1', 'kill'), // first ball kill
      pass('r2', '-'),
      hit('r2', 'kill'), // a bad pass still counts when the first attack scores
      pass('r3', '#'),
      hit('r3', 'play'),
      hit('r3', 'kill'), // second attack: side-out, but not first ball
      pass('r4', '='), // ace against us
      inRally('r4', { ...point(next(), 'opponent'), reason: 'opp_ace' as const }),
      inRally('r5', { ...point(next(), 'own'), reason: 'opp_serve_error' as const }), // not in play
    ]);
    expect(firstBallSideOut(state, 1)).toEqual({ won: 2, total: 4 });
  });

  it('gives no first ball after an overpass, even when we score later', () => {
    const state = makeGame([pass('r1', '/'), hit('r1', 'kill')]);
    expect(firstBallSideOut(state, 1)).toEqual({ won: 0, total: 1 });
  });

  it('separates sets and stays empty without receptions', () => {
    const state = makeGame([pass('r1', '+'), hit('r1', 'kill'), pass('r1', '+', 2), hit('r1', 'err', 'B', 1, 2)]);
    expect(firstBallSideOut(state, 2)).toEqual({ won: 0, total: 1 });
    expect(firstBallSideOut(state, null)).toEqual({ won: 1, total: 2 });
    expect(firstBallSideOut(makeGame(), null)).toEqual({ won: 0, total: 0 });
  });

  it('mirrors the rule for a scouted opponent and stays unknown without scouting', () => {
    const serves = [serve('r1', '+', '-'), serve('r2', '!', '!'), serve('r3', '=', '#'), serve('r4', null, '=')];
    const state = makeGame([
      ...serves,
      theirHit('r1', '13', 'kill', '+'),
      theirHit('r2', '16', 'play', '!'),
      theirHit('r2', '16', 'kill', null), // transition
    ]);
    expect(opponentFirstBallSideOut(state, 1)).toEqual({ won: 1, total: 3 });
    expect(opponentFirstBallSideOut(makeGame(serves), 1)).toBeNull();
  });
});

describe('first ball recorded live, without opponent scouting', () => {
  // Plays the taps through the real rally flow and returns the saved match.
  const play = (...taps: RallyAction[]) => {
    const game = makeGame();
    let rally = freshRally('opponent', 1, 'live');
    let events: MatchEvent[] = [];
    let n = 0;
    for (const tap of taps) {
      const result = transitionRally(
        rally,
        tap,
        { gameState: game, set: 1, court: courtState(game, 1), selected: 'B', opponent: null },
        { eventId: () => `live-${n++}`, now: () => 1000 + n },
      );
      if (!result) throw new Error(`Tap not possible: ${tap.kind}`);
      if (result.kind === 'pending') rally = result.pending;
      else events = result.events;
    }
    return makeGame(events);
  };
  const receive = { kind: 'pass', code: '+' } as const;
  const kill = { kind: 'attack', code: 'kill' } as const;
  const over = { kind: 'freeball' } as const;

  it('counts pass, then kill', () => {
    const state = play(receive, kill);
    expect(firstBallSideOut(state, 1)).toEqual({ won: 1, total: 1 });
    expect(ownFirstBallSets(state, 1)).toHaveLength(1);
  });

  it.each<[string, RallyAction[]]>([
    ['freeball over, their attack, our kill', [receive, over, { kind: 'oppAttack', code: 'play' }, kill]],
    ['freeball over, freeball back, our kill', [receive, over, over, kill]],
    ['freeball over that they let drop', [receive, over, { kind: 'theirFault' }]],
    [
      'our attack dug, their attack, our kill',
      [receive, { kind: 'attack', code: 'play' }, { kind: 'oppAttack', code: 'play' }, kill],
    ],
    ['recycled attack, then our kill', [receive, { kind: 'attack', code: 'rec' }, kill]],
    ['overpass, their attack, our kill', [{ kind: 'pass', code: '/' }, { kind: 'oppAttack', code: 'play' }, kill]],
  ])('does not count %s', (_, taps) => {
    const state = play(...taps);
    expect(
      state.events.some((event) => (event.kind === 'stat' || event.kind === 'point') && pointWinner(event) === 'own'),
    ).toBe(true);
    expect(firstBallSideOut(state, 1)).toEqual({ won: 0, total: 1 });
  });

  it('keeps a freeball rally out of the setter distribution and survives saving', () => {
    const state = play(receive, over, { kind: 'oppAttack', code: 'play' }, kill);
    const reloaded = JSON.parse(JSON.stringify(state)) as GameState;
    expect(ownFirstBallSets(reloaded, 1)).toEqual([]);
    expect(firstBallSideOut(reloaded, 1)).toEqual({ won: 0, total: 1 });
  });
});

describe('setter distribution', () => {
  it('groups # with +, keeps ! apart and drops − and transition', () => {
    const state = makeGame([
      theirHit('r1', '13', 'kill', '#'),
      theirHit('r2', '13', 'play', '+'),
      theirHit('r3', '5', 'err', '+'),
      theirHit('r4', '16', 'play', '!'),
      theirHit('r5', '16', 'play', '-'),
      theirHit('r6', '16', 'play', null),
      theirHit('r7', '', 'play', '+'), // attacker not tapped
    ]);
    const sets = opponentFirstBallSets(state, 1);
    expect(hitterShares(sets, 'good').map((r) => [r.id, r.count])).toEqual([
      ['13', 2],
      ['5', 1],
    ]);
    expect(hitterShares(sets, 'good')[0].share).toBeCloseTo(2 / 3);
    expect(hitterShares(sets, 'ok').map((r) => [r.id, r.count])).toEqual([['16', 1]]);
  });

  it('reads our own distribution from the first attack only', () => {
    const state = makeGame([
      pass('r1', '+'),
      hit('r1', 'play', 'B', 3),
      hit('r1', 'kill', 'C', 3),
      pass('r2', '!'),
      hit('r2', 'kill', 'D', 4),
      pass('r3', '-'),
      hit('r3', 'kill', 'E', 5),
    ]);
    expect(ownFirstBallSets(state, 1)).toEqual([
      { id: 'B', rotation: 3, quality: 'good', cat: null },
      { id: 'D', rotation: 4, quality: 'ok', cat: null },
    ]);
  });
});

describe('next set hint', () => {
  it('calculates the chance of an even setter', () => {
    // 5 or 6 of 6 at 1/4: (6 · 3 + 1) / 4096, times four hitters
    expect(evenSetterChance(5, 6, 4)).toBeCloseTo((19 / 4096) * 4, 10);
    expect(evenSetterChance(0, 6, 4)).toBe(1);
  });

  it('uses the rotation from exactly 5 sets on', () => {
    const elsewhere = theirSets({ '16': 9 }, 'good', 2);
    expect(nextSetHint([...theirSets({ '13': 5 }), ...elsewhere], 'good', 1, null)).toEqual({
      id: '13',
      count: 5,
      total: 5,
      scope: 'rotation',
    });
    // 4 here: 9 of 13 across all rotations
    expect(nextSetHint([...theirSets({ '13': 4 }), ...elsewhere], 'good', 1, null)).toEqual({
      id: '16',
      count: 9,
      total: 13,
      scope: 'all',
    });
  });

  it('always counts ! across all rotations', () => {
    const sets = [...theirSets({ '16': 5 }, 'ok', 1), ...theirSets({ '16': 3, '13': 3 }, 'ok', 2)];
    expect(nextSetHint(sets, 'ok', 1, null)).toEqual({ id: '16', count: 8, total: 11, scope: 'all' });
  });

  it('stays silent without a clear favorite, with a tie or with too few sets', () => {
    expect(nextSetHint(theirSets({ '13': 7, '16': 6, '5': 6, '11': 5, '2': 3 }), 'good', 1, null)).toBeNull();
    expect(nextSetHint(theirSets({ '13': 6, '16': 6 }), 'good', 1, null)).toBeNull();
    expect(nextSetHint(theirSets({ '13': 4 }), 'good', 1, null)).toBeNull();
    expect(nextSetHint([], 'good', null, null)).toBeNull();
  });

  it('counts a substituted hitter in the total but never names her', () => {
    const sets = theirSets({ '13': 8, '16': 2 });
    expect(nextSetHint(sets, 'good', 1, ['13', '16'])?.id).toBe('13');
    expect(nextSetHint(sets, 'good', 1, ['16', '5'])).toBeNull(); // 2 of 10 is no pattern
    expect(hitterShares(sets, 'good')[0]).toMatchObject({ id: '13', count: 8 });
  });
});

describe('opponent report', () => {
  const scouted = (events: MatchEvent[]): GameState => ({
    ...makeGame(events),
    oppScout: true,
    oppLineups: {
      1: {
        nums: ['10', '16', '5', '13', '11', '2'],
        roles: ['S', 'OH', 'MB', 'OPP', 'OH', 'MB'],
        libero: { mode: 'none', rec: '', def: '', replaces: [] },
        capture: { kind: 'start' },
      },
    },
  });

  it('splits their attacks into in system, out and transition', () => {
    const state = makeGame([
      theirHit('r1', '13', 'kill', '#'),
      theirHit('r2', '13', 'err', '!'),
      theirHit('r3', '13', 'blk', null),
      theirHit('r4', '?', 'play', '/'),
    ]);
    const [first, unknown] = opponentAttackRows(state, 1);
    expect(first).toMatchObject({ id: '13', total: 3, kills: 1, errors: 1, blocked: 1 });
    expect(first.situations).toMatchObject({
      in: { total: 1, kills: 1 },
      out: { total: 1, errors: 1 },
      transition: { total: 1, blocked: 1 },
    });
    expect(unknown).toMatchObject({ id: '', total: 1, situations: { transition: { total: 1 } } });
  });

  it('finds their server on P1 and rotates only after their side-out', () => {
    // They serve first with 10. She makes an ace, then a serve error. Our serve is lost, so 16 serves next.
    const state = scouted([
      pass('r1', '='),
      inRally('r1', { ...point(next(), 'opponent'), reason: 'opp_ace' as const }),
      inRally('r2', { ...point(next(), 'own'), reason: 'opp_serve_error' as const }),
      inRally('r3', point(next(), 'opponent')),
      pass('r4', '+'),
      hit('r4', 'kill'),
    ]);
    expect(opponentServeRows(state, 1)).toEqual([
      { id: '10', total: 2, aces: 1, errors: 1 },
      { id: '16', total: 1, aces: 0, errors: 0 },
    ]);
  });

  it('turns our phases into their side-out and break', () => {
    // R1: they win their first serve (break 1/2), we side out. Then they side out in R1 (1/1) and serve from R6.
    const state = scouted([
      inRally('r1', point(next(), 'opponent')),
      inRally('r2', point(next(), 'own')),
      inRally('r3', point(next(), 'opponent')),
      inRally('r4', point(next(), 'own')),
    ]);
    const rows = opponentRotationRows(state, 1);
    expect(rows[0]).toEqual({ rotation: 1, sideOut: { won: 1, total: 1 }, breakPoint: { won: 1, total: 2 } });
    expect(rows[5]).toEqual({ rotation: 6, sideOut: { won: 0, total: 0 }, breakPoint: { won: 0, total: 1 } });
  });

  it('rates each of our servers by their passes', () => {
    const state = makeGame([
      serve('r1', '#', '-', 'A'),
      serve('r2', '!', '!', 'A'),
      serve('r3', '=', '#', 'A'),
      serve('r4', null, '=', 'A'), // error: no pass to rate
      serve('r5', '+', '-', 'B'),
    ]);
    expect(pressureByServer(state, 1)).toEqual([
      { id: 'A', serves: 3, positive: 1 },
      { id: 'B', serves: 1, positive: 1 },
    ]);
  });
});

describe('shared report rules', () => {
  it('flags fewer than five observations and assigns a pipe to the outside role', () => {
    expect(lowSample(4)).toBe(true);
    expect(lowSample(5)).toBe(false);
    expect(catRole('PIPE')).toBe('OH');
    expect(catRole('MB')).toBe('MB');
    expect(catRole(null)).toBeNull();
  });
  it('uses the scouting flag or evidence of a recorded opponent number', () => {
    const state = makeGame();
    expect(isScouted(state)).toBe(false);
    expect(isScouted({ ...state, oppScout: true })).toBe(true);
    const event = {
      kind: 'oppAttack',
      code: 'kill',
      id: 'op',
      timestamp: 1,
      set: 1,
      slot: null,
      cat: null,
      rot: null,
    } as const;
    expect(isScouted(makeGame([{ ...event, num: ' ' }]))).toBe(false);
    expect(isScouted(makeGame([{ ...event, num: '9' }]))).toBe(true);
  });
});
