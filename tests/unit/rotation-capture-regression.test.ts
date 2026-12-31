import { describe, expect, it } from 'vitest';
import {
  captureOpponentLineup,
  emptyOppLineup,
  oppCourt,
  rewindOpponentCapture,
} from '../../src/domain/lineup/opponentCourt';
import { pointDistribution } from '../../src/domain/analysis/pointDistribution';
import { quickPoints } from '../../src/domain/analysis/quickAnalysis';
import type { GameState } from '../../src/contracts/match';
import type { OppLineup, OppRole } from '../../src/contracts/lineup';
import type { PendingRally } from '../../src/contracts/events';
import { attack, makeGame, point } from '../fixtures/game';

const lineup = (rotation: number): OppLineup => ({
  ...emptyOppLineup(),
  nums: ['11', '12', '13', '14', '15', '16'],
  roles: Array.from({ length: 6 }, (_, index): OppRole => (index === rotation - 1 ? 'S' : 'OH')),
  libero: { mode: 'one', rec: '17', def: '', replaces: [2, 5] },
});
const setup = (events: GameState['events']): GameState => {
  const state = makeGame(events);
  state.lineups[1].firstServe = 'own';
  return state;
};

describe('IDS-119 RV-B01a: rewind a captured opponent court', () => {
  it('reverses an anchored side-out, preserves slots, and rotates once on replay', () => {
    const sideOut = { ...point('side-out', 'opponent'), rallyId: 'r' };
    const state = setup([point('before', 'own'), sideOut]);
    state.oppLineups = { 1: captureOpponentLineup(state, 1, lineup(6), 2000) };
    const captured = state.oppLineups[1];
    expect(oppCourt(state, 1).rotation).toBe(6);
    const next = rewindOpponentCapture(state, { ...state, events: state.events.slice(0, -1) })!;
    expect(next).not.toBeNull();
    expect(oppCourt(next, 1)).toMatchObject({
      rotation: 1,
      posSlot: [5, 0, 1, 2, 3, 4],
      nums: captured.nums,
      roles: captured.roles,
    });
    expect(next.oppLineups![1].libero.replaces).toEqual(captured.libero.replaces);
    expect(next.oppLineups![1].capture).toMatchObject({ kind: 'current', afterEventId: 'before', positionOffset: 5 });
    const replayed = { ...next, events: [...next.events, { ...sideOut, id: 'replacement', timestamp: 3000 }] };
    expect(oppCourt(replayed, 1).rotation).toBe(6);
    expect(oppCourt(JSON.parse(JSON.stringify(replayed)), 1)).toEqual(oppCourt(replayed, 1));
    expect(oppCourt(state, 1).rotation).toBe(6); // original immutable redo snapshot
    expect(state.oppLineups![1]).toEqual(captured);
  });

  it('handles Back with a restored compatible pending action without changing its identity', () => {
    const state = setup([point('before', 'own'), { ...point('end', 'opponent'), rallyId: 'r' }]);
    state.oppLineups = { 1: captureOpponentLineup(state, 1, lineup(6), 2000) };
    const pending: PendingRally = {
      id: 'r',
      set: 1,
      servingTeam: 'own',
      step: 'opp_attack',
      history: [],
      actions: [
        { ...attack('serve', 'play'), skill: 'serve', code: '+', oppPass: '+', oppPassSlot: 1, oppPassNum: '12' },
      ],
    };
    const next = rewindOpponentCapture(state, {
      ...state,
      events: state.events.slice(0, -1),
      pending,
      lastRally: null,
    });
    expect(next?.pending).toEqual(pending);
    expect(next && oppCourt(next, 1).rotation).toBe(1);
    const incompatible: PendingRally = {
      ...pending,
      actions: [
        { ...attack('serve', 'play'), skill: 'serve', code: '+', oppPass: '+', oppPassSlot: 1, oppPassNum: '99' },
      ],
    };
    expect(
      rewindOpponentCapture(state, { ...state, events: state.events.slice(0, -1), pending: incompatible }),
    ).toBeNull();
  });

  it('leaves normal undo after the anchor intact and reverses a known manual rotation', () => {
    const state = setup([point('before', 'own'), { kind: 'oppRotate', id: 'fix', set: 1, delta: -1, timestamp: 1000 }]);
    state.oppLineups = { 1: captureOpponentLineup(state, 1, lineup(2), 2000) };
    const later = { ...state, events: [...state.events, point('later', 'own')] };
    const ordinary = { ...later, events: state.events };
    expect(rewindOpponentCapture(later, ordinary)).toBe(ordinary);
    const next = rewindOpponentCapture(state, { ...state, events: state.events.slice(0, -1) });
    expect(next && oppCourt(next, 1).rotation).toBe(1);
    expect(next && oppCourt({ ...next, events: state.events }, 1).rotation).toBe(2);
  });

  it('refuses non-invertible changes and missing anchors instead of inventing a lineup', () => {
    const state = setup([{ kind: 'oppSub', id: 'sub', set: 1, slot: 2, role: 'OH', num: '21', timestamp: 1000 }]);
    state.oppLineups = { 1: captureOpponentLineup(state, 1, lineup(1), 2000) };
    expect(rewindOpponentCapture(state, { ...state, events: [] })).toBeNull();
    const missing = { ...state, events: [] };
    expect(oppCourt(missing, 1)).toMatchObject({ has: false, rotation: null });
    const unknown = setup([point('unclear-side-out', 'opponent')]);
    unknown.lineups[1].firstServe = null;
    unknown.oppLineups = { 1: captureOpponentLineup(unknown, 1, lineup(6), 2000) };
    expect(rewindOpponentCapture(unknown, { ...unknown, events: [] })).toBeNull();
  });
});

describe('IDS-119 RV-B01b: do not infer rotation across winner conflicts', () => {
  it('marks the next phase unknown, resumes known serve phases, and isolates the next set', () => {
    const state = setup([
      point('known-before', 'own'),
      { ...point('conflict-a', 'own'), rallyId: 'conflict' },
      { ...point('conflict-b', 'opponent'), rallyId: 'conflict' },
      point('after-1', 'own'),
      point('after-2', 'own'),
      point('after-3', 'opponent'),
      point('new-set', 'own', 2),
    ]);
    state.lineups[2] = { ...state.lineups[1], firstServe: 'own' };
    state.oppLineups = {
      1: { ...lineup(1), capture: { kind: 'start' } },
      2: { ...lineup(2), capture: { kind: 'start' } },
    };
    const one = quickPoints(state, 1);
    expect(one.phaseTotals).toEqual({ so: { won: 0, total: 0 }, bp: { won: 2, total: 3 }, unknown: 1 });
    expect(one.unknownRotation).toBe(3);
    expect(one.rotations).toHaveLength(1);
    expect(one.rotations[0]).toMatchObject({ rotation: 1, won: 1, total: 1 });
    expect(pointDistribution(state, 1)).toMatchObject({ totals: { own: 3, opponent: 1 }, conflicts: 1 });
    expect(quickPoints(state, 2)).toMatchObject({
      unknownRotation: 0,
      phaseTotals: { bp: { won: 1, total: 1 }, unknown: 0 },
    });
    expect(quickPoints(state, null).unknownRotation).toBe(3);
  });

  it('keeps known phases for cause-only conflicts and translates a deduplicated capture boundary', () => {
    const state = setup([
      { ...attack('kill', 'kill', 'own'), rallyId: 'r' },
      { ...attack('ace', 'kill', 'own'), skill: 'serve', code: '#', rallyId: 'r' },
      { ...point('next', 'own'), timestamp: 3000 },
    ]);
    state.oppLineups = { 1: { ...lineup(3), capture: { kind: 'current', afterEventId: 'ace', at: 4000 } } };
    const result = quickPoints(state, 1);
    expect(result.phaseTotals).toEqual({ so: { won: 0, total: 0 }, bp: { won: 2, total: 2 }, unknown: 0 });
    expect(result.unknownRotation).toBe(0);
    expect(result.unknownOpponent).toBe(1);
    expect(result.rotations[0].bp.opponents.get(3)).toEqual({ won: 1, total: 1 });
    expect(pointDistribution(state, 1)).toMatchObject({
      totals: { own: 2, opponent: 0 },
      unknown: { own: 2, opponent: 0 },
      conflicts: 1,
    });
  });
});
