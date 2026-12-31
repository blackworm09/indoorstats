import { describe, expect, it } from 'vitest';
import { attackBreakdown, passRows, serveRows, setterRows, winLoss } from '../../src/application/analysis/analysis';
import {
  observeOpponentRotation,
  toggleOpponentDoubleSwitch,
  undo,
  commitRally,
} from '../../src/domain/match/matchEngine';
import { confirmOpponentStart } from '../../src/domain/match/setup';
import { hasMatchShape } from '../../src/domain/match/matchShape';
import { lightRoles, lightRotationTrack, opponentStartRotation } from '../../src/domain/lineup/opponentRotation';
import { quickPoints } from '../../src/domain/analysis/quickAnalysis';
import { inOwnRotation, rotationMarks } from '../../src/domain/analysis/ownRotationFilter';
import type { GameState } from '../../src/contracts/match';
import type { MatchEvent, StatEvent } from '../../src/contracts/events';
import type { TeamSide } from '../../src/contracts/lineup';
import { makeGame, point } from '../fixtures/game';

// Synthetic data. Expected values are worked out by hand from the volleyball rules, not from the app.
const note = (id: string) => ({ id, timestamp: 1 });
const add = (state: GameState, ...winners: TeamSide[]) =>
  winners.reduce<GameState>(
    (s, winner, i) => ({
      ...s,
      events: [...s.events, { ...point(`p${s.events.length}-${i}`, winner), rallyId: `r${s.events.length}` }],
    }),
    state,
  );
const now = (state: GameState) => lightRotationTrack(state, 1).current;
const serveFirst = (team: TeamSide | null): GameState => {
  const game = makeGame();
  return { ...game, matchId: 'm', lineups: { 1: { ...game.lineups[1], firstServe: team } } };
};
const start = (state: GameState, rotation: number) => observeOpponentRotation(state, 1, rotation, note('s'));

describe('IDS-161 opponent rotation light', () => {
  it('rotates only on an opponent side-out', () => {
    let s = start(serveFirst('own'), 1);
    expect(now(s).rotation).toBe(1);
    s = add(s, 'own');
    expect(now(s).rotation).toBe(1);
    s = add(s, 'opponent');
    expect(now(s).rotation).toBe(6);
    s = add(s, 'opponent', 'opponent');
    expect(now(s).rotation).toBe(6);
    s = add(s, 'own', 'opponent');
    expect(now(s).rotation).toBe(5);
  });
  it('does not rotate when the opponent serves first and wins', () => {
    expect(now(add(start(serveFirst('opponent'), 4), 'opponent')).rotation).toBe(4);
  });
  it('counts a double switch as the position of the setter and returns to the current base', () => {
    let s = add(start(serveFirst('own'), 5), 'opponent'); // base R4
    s = toggleOpponentDoubleSwitch(s, 1, note('d1'));
    expect(now(s)).toEqual({ rotation: 1, double: true });
    s = add(s, 'own', 'opponent'); // base R3, setter plays from P6
    expect(now(s)).toEqual({ rotation: 6, double: true });
    s = toggleOpponentDoubleSwitch(s, 1, note('d2'));
    expect(now(s)).toEqual({ rotation: 3, double: false });
    const back = undo(s) as GameState;
    expect(now(back)).toEqual({ rotation: 6, double: true });
  });
  it('counts the running rally when the double switch is noted during it', () => {
    let s = add(start(serveFirst('own'), 5), 'own');
    s = toggleOpponentDoubleSwitch(
      { ...s, pending: { id: 'z', set: 1, servingTeam: 'own', step: 'opp_attack', actions: [], history: [] } },
      1,
      note('d'),
    );
    s = add(s, 'own');
    expect([...quickPoints(s, 1).rotations[0].bp.opponents]).toEqual([
      [5, { won: 1, total: 1 }],
      [2, { won: 1, total: 1 }],
    ]);
  });
  it('fills every position and swaps only setter and opposite in a double switch', () => {
    expect(lightRoles({ rotation: 1, double: false })).toEqual(['S', 'OH', 'MB', 'OPP', 'OH', 'MB']);
    expect(lightRoles({ rotation: 4, double: false })).toEqual(['OPP', 'OH', 'MB', 'S', 'OH', 'MB']);
    expect(lightRoles({ rotation: 5, double: false })).toEqual(['MB', 'OPP', 'OH', 'MB', 'S', 'OH']);
    expect(lightRoles({ rotation: 2, double: true })).toEqual(['MB', 'S', 'OH', 'MB', 'OPP', 'OH']); // base R5
  });
  it('keeps a late observation out of the set start', () => {
    const s = observeOpponentRotation(add(serveFirst('own'), 'own', 'own'), 1, 2, note('late'));
    expect(opponentStartRotation(s, 1)).toBeNull();
    const after = add(s, 'own');
    expect(quickPoints(after, 1).rotations.flatMap((r) => [...r.bp.opponents])).toEqual([
      [null, { won: 2, total: 2 }],
      [2, { won: 1, total: 1 }],
    ]);
    expect(quickPoints(after, 1).unknownOpponent).toBe(2);
  });
  it('does not guess after conflicting winners or an unknown first serve', () => {
    const conflict: MatchEvent[] = [
      { ...point('a', 'own'), rallyId: 'x' },
      { ...point('b', 'opponent'), rallyId: 'x' },
    ];
    const s = start(serveFirst('own'), 3);
    expect(now({ ...s, events: conflict }).rotation).toBeNull();
    expect(now(add(start(serveFirst(null), 3), 'opponent')).rotation).toBeNull();
  });
  it('gives no double switch without a known rotation, and stays optional', () => {
    const s = add(serveFirst('own'), 'own');
    expect(toggleOpponentDoubleSwitch(s, 1, note('d'))).toBe(s);
    expect(now(s).rotation).toBeNull();
  });
  it('saves the start only before play and not with full scouting', () => {
    const s = serveFirst(null);
    expect(confirmOpponentStart(s, 'm', 6)?.oppStartRotations).toEqual({ 1: 6 });
    expect(confirmOpponentStart(confirmOpponentStart(s, 'm', 6)!, 'm', null)?.oppStartRotations).toEqual({});
    expect(confirmOpponentStart(s, 'm', 7)).toBeNull();
    expect(confirmOpponentStart({ ...s, oppScout: true, oppRoster: undefined }, 'm', 2)).toBeNull();
    expect(confirmOpponentStart(add(s, 'own'), 'm', 2)).toBeNull();
  });
  it('lets a captured lineup win over the light input', () => {
    const s = add(
      {
        ...start(serveFirst('own'), 2),
        oppScout: true,
        oppLineups: {
          1: {
            nums: ['1', '2', '3', '4', '5', '6'],
            roles: ['OH', 'MB', 'OPP', 'OH', 'S', 'MB'],
            libero: { mode: 'none', rec: '', def: '', replaces: [] },
            capture: { kind: 'start' },
          },
        },
      },
      'own',
    );
    expect(opponentStartRotation(s, 1)).toBe(5);
    expect([...quickPoints(s, 1).rotations[0].bp.opponents.keys()]).toEqual([5]);
  });
  it('survives saving and reloading, and leaves older matches alone', () => {
    const s = toggleOpponentDoubleSwitch(add(start(serveFirst('own'), 5), 'opponent'), 1, note('d'));
    const loaded = JSON.parse(JSON.stringify(s));
    expect(hasMatchShape(loaded)).toBe(true);
    expect(now(loaded)).toEqual(now(s));
    expect(now(add(serveFirst('own'), 'opponent')).rotation).toBeNull();
  });
  it('meets at most two opponent rotations per own rotation in a set without subs', () => {
    let s = start(serveFirst('opponent'), 4);
    s = add(s, ...Array.from({ length: 48 }, (_, i): TeamSide => ([0, 1, 1, 0, 1, 0, 0][i % 7] ? 'own' : 'opponent')));
    for (const row of quickPoints(s, 1).rotations) {
      expect(row.so.opponents.size).toBeLessThanOrEqual(1);
      expect(row.bp.opponents.size).toBeLessThanOrEqual(1);
    }
  });
});

// Rallies: our reception, setter credit, attack. Setter A starts in P1, the opponent serves first.
let n = 0;
const rally = (set: number, pass: '#' | '-', code: 'kill' | 'err'): MatchEvent[] => {
  const rallyId = `q${++n}`;
  const base = { kind: 'stat' as const, rallyId, set, timestamp: n };
  const grade = code === 'kill' ? ('plus' as const) : ('minus' as const);
  return [
    {
      ...base,
      id: `${rallyId}p`,
      playerId: 'B',
      skill: 'pass',
      grade: pass === '#' ? 'plus' : 'minus',
      code: pass,
      point: null,
    },
    { ...base, id: `${rallyId}s`, playerId: 'A', skill: 'set', grade, code, point: null },
    {
      ...base,
      id: `${rallyId}a`,
      playerId: 'C',
      skill: 'attack',
      grade,
      code,
      point: code === 'kill' ? 'own' : 'opponent',
    },
  ] as StatEvent[];
};
const played = (): GameState => {
  const game = makeGame();
  const lineup = game.lineups[1];
  const events = [
    ...rally(1, '#', 'err'),
    ...rally(1, '#', 'kill'), // R1: 1:1, side-out, then R6
    { ...point('b1', 'opponent'), rallyId: 'b1' }, // R6 serving: 0:1
    ...rally(1, '-', 'kill'), // R6 side-out: 1:1, then R5
    ...rally(2, '#', 'kill'), // set 2, R1: 1:0
  ];
  return {
    ...game,
    events,
    setHistory: [
      { own: 25, opponent: 20 },
      { own: 25, opponent: 20 },
    ],
    lineups: { 1: lineup, 2: lineup },
  };
};

describe('IDS-162 shared set and rotation filter', () => {
  const totals = (s: GameState, set: number | null) => ({
    attack: attackBreakdown(s, set)[0]?.line.att ?? 0,
    kills: attackBreakdown(s, set)[0]?.line.kills ?? 0,
    pass: passRows(s, set)[0]?.n ?? 0,
    serve: serveRows(s, set)[0]?.n ?? 0,
    sets: setterRows(s, set)[0]?.att ?? 0,
    c: winLoss(s, set).C ?? 0,
  });
  const scoped = (set: number | null, rotation: number) => {
    const s = played();
    return totals(inOwnRotation(s, quickPoints(s, set), rotation), set);
  };
  it('applies set and own rotation to every player figure', () => {
    expect(scoped(1, 1)).toEqual({ attack: 2, kills: 1, pass: 2, serve: 0, sets: 2, c: 0 });
    expect(scoped(1, 6)).toEqual({ attack: 1, kills: 1, pass: 1, serve: 0, sets: 0, c: 1 }); // reception "-" gives no setter credit
    expect(scoped(1, 3)).toEqual({ attack: 0, kills: 0, pass: 0, serve: 0, sets: 0, c: 0 });
    expect(scoped(null, 1)).toEqual({ attack: 3, kills: 2, pass: 3, serve: 0, sets: 3, c: 1 });
  });
  it('splits all figures without losing or repeating any', () => {
    const s = played();
    const parts = [1, 2, 3, 4, 5, 6].map((r) => scoped(null, r));
    for (const [key, value] of Object.entries(totals(s, null))) {
      expect(parts.reduce((sum, part) => sum + part[key as keyof typeof part], 0)).toBe(value);
    }
  });
  it('does not change the match', () => {
    const s = played();
    const before = JSON.stringify(s);
    inOwnRotation(s, quickPoints(s, 1), 1);
    expect(JSON.stringify(s)).toBe(before);
  });
  it('marks ties together and invents no extremes', () => {
    const row = (rotation: number, won: number, total: number) =>
      ({ rotation, won, total }) as Parameters<typeof rotationMarks>[0][number];
    expect(rotationMarks([row(1, 1, 2), row(2, 2, 4), row(3, 0, 3)])).toEqual({
      best: new Set([1, 2]),
      weakest: new Set([3]),
    });
    expect(rotationMarks([row(1, 1, 2)]).best.size).toBe(0);
    expect(rotationMarks([row(1, 1, 2), row(4, 3, 6)]).weakest.size).toBe(0);
  });
  it('counts our double switch as the position of the setter on court', () => {
    const game = makeGame();
    const players = [
      ...game.players,
      { id: 'S2', name: 'S2', number: '9', role: 'setter' as const },
      { id: 'O2', name: 'O2', number: '10', role: 'opposite' as const },
    ];
    const sub = (id: string, inId: string, outId: string): MatchEvent => ({
      kind: 'sub',
      id,
      set: 1,
      inId,
      outId,
      counts: true,
      timestamp: 1,
    });
    // Setter A in P4, opposite D in P1. S2 comes in for D, O2 for A: the setter now plays from P1.
    const s: GameState = {
      ...game,
      players,
      lineups: { 1: { ...game.lineups[1], positions: ['D', 'E', 'F', 'A', 'B', 'C'] } },
      events: [point('1', 'opponent'), sub('x', 'S2', 'D'), sub('y', 'O2', 'A'), point('2', 'opponent')],
    };
    expect(quickPoints(s, 1).rotations.map((r) => [r.rotation, r.total])).toEqual([
      [4, 1],
      [1, 1],
    ]);
  });
  it('keeps Back and Undo working after a double switch', () => {
    let s = start(serveFirst('own'), 4);
    s = commitRally(s, [{ ...point('p', 'own'), rallyId: 'z' }], 'z');
    s = toggleOpponentDoubleSwitch(s, 1, note('d'));
    s = undo(undo(s) as GameState) as GameState;
    expect(s.events).toEqual([]);
    expect(now(s).rotation).toBe(4);
  });
});
