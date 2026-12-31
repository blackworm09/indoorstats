import { describe, expect, it } from 'vitest';
import { back, canBack, canUndo, redoCandidate, undo } from '../../src/domain/match/matchEngine';
import type { GameState } from '../../src/contracts/match';
import type { MatchEvent, PendingRally } from '../../src/contracts/events';
import type { OppLineup } from '../../src/contracts/lineup';
import { attack, makeGame, point } from '../fixtures/game';

// IDS-156: characterization of the original App callbacks, including legacy history.
const rallyId = 'synthetic-rally';
const action = { ...attack('action', 'play'), rallyId };
const terminal = { ...point('terminal', 'opponent'), rallyId };
const pending: PendingRally = {
  id: rallyId,
  set: 1,
  servingTeam: 'own',
  step: 'our_attack',
  actions: [action],
  trail: ['first', 'second'],
  lastAt: 1010,
  history: [{ step: 'opp_attack', actionCount: 0 }],
};
const snapshot = { set: 1, rallyId, pending };
const timeout = (timestamp: number): MatchEvent => ({
  kind: 'timeout',
  id: 'timeout',
  set: 1,
  team: 'own',
  timestamp,
});
const opponent = (afterEventId: string): OppLineup => ({
  nums: ['11', '12', '13', '14', '15', '16'],
  roles: ['S', 'OH', 'MB', 'OPP', 'OH', 'MB'],
  libero: { mode: 'none', rec: '', def: '', replaces: [] },
  capture: { kind: 'current', afterEventId, at: 1100 },
});
const previous = (state: GameState) => back(state, state.players);

describe('Back', () => {
  it('restores a single history entry, preserving events and time, with legacy trail defaults', () => {
    const state = { ...makeGame([timeout(1010)]), pending };
    const expected = {
      ...state,
      pending: {
        ...pending,
        step: 'opp_attack',
        actions: [],
        trail: [],
        history: [],
      },
    };
    expect(canBack(state)).toBe(true);
    const result = previous(state);
    expect(result).toEqual(expected);
    expect(typeof result === 'object' && result.events).toBe(state.events);
    expect(previous({ ...state, pending: { ...pending, trail: undefined } })).toEqual(expected);
    expect(state.pending).toBe(pending);
  });

  it('reopens the point snapshot and removes matching rally IDs across sets', () => {
    const unrelated = point('old-point', 'own', 2);
    const state = {
      ...makeGame([unrelated, action, terminal, { ...action, id: 'legacy-other-set', set: 2 }]),
      lastRally: snapshot,
    };
    expect(canBack(state)).toBe(true);
    expect(previous(state)).toEqual({ ...state, events: [unrelated], pending, lastRally: null });
    const afterTimeout = { ...state, events: [...state.events, timeout(1010)] };
    expect(canBack(afterTimeout)).toBe(false);
    expect(previous(afterTimeout)).toBe(afterTimeout);
  });

  it('checks inactive snapshot players before the last-event guard only without Pending', () => {
    const state = { ...makeGame([terminal, timeout(1010)]), lastRally: snapshot };
    const active = state.players.filter((p) => p.id !== 'A');
    expect(canBack(state)).toBe(false);
    expect(back(state, active)).toBe('inactive-player');
    const empty = { ...state, pending: { ...pending, actions: [], history: [] } };
    expect(back(empty, active)).toBe(empty);
  });

  it('rewinds a reversible capture and rejects an unknown anchor', () => {
    const state = {
      ...makeGame([terminal]),
      lastRally: { ...snapshot, pending: { ...pending, actions: [] } },
      oppLineups: { 1: opponent(terminal.id) },
    };
    const result = previous(state);
    expect(result).toMatchObject({
      events: [],
      lastRally: null,
      pending: { id: rallyId, actions: [] },
      oppLineups: {
        1: {
          nums: ['11', '12', '13', '14', '15', '16'],
          capture: { kind: 'current', afterEventId: null, at: 1100, positionOffset: 0 },
        },
      },
    });
    const uncertain = { ...state, oppLineups: { 1: opponent('unknown') } };
    expect(previous(uncertain)).toBe('opponent-capture');
    expect(undo(uncertain)).toBe('opponent-capture');
  });
});

describe('Undo and Redo candidates', () => {
  const sides: MatchEvent[] = [
    { kind: 'sub', id: 'sub', set: 1, inId: 'B', outId: 'A', counts: true, timestamp: 1000 },
    { kind: 'rotate', id: 'rotate', set: 1, delta: 1, timestamp: 1000 },
    timeout(1000),
    { kind: 'oppSub', id: 'opp-sub', set: 1, slot: 1, num: '22', role: 'OH', timestamp: 1000 },
    { kind: 'oppRotate', id: 'opp-rotate', set: 1, delta: -1, timestamp: 1000 },
    { kind: 'oppLibero', id: 'opp-libero', set: 1, libero: opponent('anchor').libero, timestamp: 1000 },
  ];

  it.each(sides)('uses the first Pending timestamp and removes a $kind alone at equality and after it', (side) => {
    const otherSet = point('other', 'own', 2);
    for (const timestamp of [1000, 1005, 1020]) {
      const state = { ...makeGame([{ ...side, timestamp }, otherSet]), pending, lastRally: snapshot };
      const result = undo(state);
      expect(result).toEqual({ ...state, events: [otherSet] });
      expect(typeof result === 'object' && result.pending).toBe(pending);
    }
    const earlier = { ...makeGame([{ ...side, timestamp: 999 }]), pending };
    const result = undo(earlier);
    expect(result).toEqual({ ...earlier, pending: null });
    expect(typeof result === 'object' && result.events).toBe(earlier.events);
  });

  it('drops empty or other-set Pending before clearing the first serve and returns the original no-op reference', () => {
    const initial = makeGame();
    const empty = { ...initial, pending: { ...pending, actions: [] } };
    expect(canUndo(empty)).toBe(true);
    expect(undo(empty)).toEqual(initial);
    const otherSet = { ...initial, pending: { ...pending, set: 2 } };
    expect(undo(otherSet)).toEqual(initial);
    const noServe = { ...initial, lineups: { 1: { ...initial.lineups[1], firstServe: null } } };
    expect(undo(initial)).toEqual(noServe);
    expect(canUndo(noServe)).toBe(false);
    expect(undo(noServe)).toBe(noServe);
    const otherOnly = { ...noServe, pending: otherSet.pending };
    expect(canUndo(otherOnly)).toBe(false);
    expect(undo(otherOnly)).toEqual(noServe);
  });

  it('selects exact saved references for Redo after removing a side event and a whole rally', () => {
    const original = { ...makeGame([action, terminal, timeout(1010)]), lastRally: snapshot };
    const withoutTimeout = { ...original, events: [action, terminal] };
    expect(undo(original)).toEqual(withoutTimeout);
    expect(undo(withoutTimeout)).toEqual({ ...original, events: [], pending: null, lastRally: null });
    expect(redoCandidate([original, withoutTimeout])).toBe(withoutTimeout);
    expect(redoCandidate([original])).toBe(original);
    expect(redoCandidate([])).toBeUndefined();
  });

  it('rejects non-invertible capture before checking inactive court references', () => {
    const substitution = sides[3];
    const state = {
      ...makeGame([substitution]),
      activeRosterIds: ['B', 'C', 'D', 'E', 'F'],
      oppLineups: { 1: opponent(substitution.id) },
    };
    expect(undo(state)).toBe('opponent-capture');
    expect(undo({ ...state, oppLineups: undefined })).toBe('inactive-player');
  });
});
