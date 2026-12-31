import { describe, expect, it } from 'vitest';
import { courtState } from '../../src/domain/lineup/court';
import {
  appendMatchEvent,
  applyOpponentEvent,
  applyTimeout,
  chooseFirstServe,
  commitRally,
  countTimeouts,
  finishSet,
  reopenPoint,
  reopenSet,
  substitution,
  updatePending,
} from '../../src/domain/match/matchEngine';
import type { GameState } from '../../src/contracts/match';
import type { OppAttackEvent, OppSubEvent, PendingRally, TimeoutEvent } from '../../src/contracts/events';
import type { Player } from '../../src/contracts/lineup';
import { attack, makeGame, point } from '../fixtures/game';

// IDS-156: characterize the App transitions with explicit synthetic inputs.
const event = { ...point('new-point', 'own'), rallyId: 'rally' };
const pending: PendingRally = {
  id: 'rally',
  set: 1,
  step: 'our_attack',
  servingTeam: 'own',
  actions: [],
  history: [],
};
const timeout: TimeoutEvent = { kind: 'timeout', id: 'timeout', set: 1, team: 'own', timestamp: 3000 };

describe('Live match transitions', () => {
  it('updates Pending and captures a snapshot only with both the snapshot and a rally ID', () => {
    const before = makeGame([point('earlier', 'opponent')]);
    const open = updatePending(before, pending);
    expect(open.pending).toBe(pending);
    expect(open.events).toBe(before.events);
    expect(before.pending).toBeNull();
    const committed = commitRally(open, [event], event.rallyId, pending);
    expect(committed.events).toEqual([point('earlier', 'opponent'), event]);
    expect(committed.events[1]).toBe(event);
    expect(committed.pending).toBeNull();
    expect(committed.lastRally).toEqual({ set: 1, rallyId: 'rally', pending });
    expect(committed.lastRally?.pending).toBe(pending);
    expect(commitRally(committed, [point('single', 'own')], undefined, pending).lastRally).toBeNull();
    expect(commitRally(committed, [event], event.rallyId).lastRally).toBeNull();
    expect(
      commitRally({ ...open, setHistory: [{ own: 25, opponent: 21 }] }, [event], event.rallyId, pending).lastRally?.set,
    ).toBe(2);
  });

  it('selects first serve only with a lineup and preserves other sets and events', () => {
    const before = makeGame();
    expect(chooseFirstServe(before, 2, 'own')).toBe(before);
    const next = chooseFirstServe(before, 1, 'own');
    expect(next.lineups[1].firstServe).toBe('own');
    expect(before.lineups[1].firstServe).toBe('opponent');
    expect(next.events).toBe(before.events);
  });

  it('validates timeouts against the latest set, team limit, and match result', () => {
    const before = {
      ...makeGame([
        { ...timeout, id: 'other-team', team: 'opponent' },
        { ...timeout, id: 'other-set', set: 2 },
      ]),
      pending,
    };
    const first = applyTimeout(before, timeout);
    const second = applyTimeout(first, { ...timeout, id: 'timeout-2' });
    expect(countTimeouts(second.events, 1, 'own')).toBe(2);
    expect(countTimeouts(second.events, 1, 'opponent')).toBe(1);
    expect(countTimeouts(second.events, 2, 'own')).toBe(1);
    expect(first.events.at(-1)).toBe(timeout);
    expect(first.pending).toBe(pending);
    expect(applyTimeout(second, { ...timeout, id: 'timeout-3' })).toBe(second);
    const stale = { ...before, setHistory: [{ own: 25, opponent: 23 }] };
    expect(applyTimeout(stale, timeout)).toBe(stale);
    const done = { ...before, sets: { own: 3, opponent: 0 } };
    expect(applyTimeout(done, timeout)).toBe(done);
  });

  it('preserves normal substitution, libero swaps and legacy mixed-role handling', () => {
    const base = makeGame();
    const bench: Player = { id: 'G', name: 'G', number: '7', role: 'outside' };
    const libero: Player = { id: 'L', name: 'L', number: '8', role: 'libero' };
    const secondLibero: Player = { id: 'M', name: 'M', number: '9', role: 'libero' };
    const roster = [...base.players, bench, libero, secondLibero];
    const current = {
      ...base,
      players: roster,
      activeRosterIds: roster.map((p) => p.id),
      lineups: { 1: { ...base.lineups[1], liberoId: 'L', liberoReplaces: ['F'] } },
    };
    const court = courtState(current, 1);
    expect(court.display).toEqual(['A', 'B', 'C', 'D', 'E', 'L']);
    expect(substitution(current, 1, roster, court, 'B', 'A')).toBeNull();
    // F is off court for the libero: she comes back and is substituted in the same interruption.
    expect(substitution(current, 1, roster, court, 'G', 'F')).toEqual({
      inPlayer: bench,
      outPlayer: base.players[5],
      counts: true,
    });
    expect(substitution(current, 1, roster, court, 'L', 'F')).toBeNull();
    expect(substitution(current, 1, roster, court, 'L', 'A')).toBeNull();
    expect(substitution(current, 1, roster, court, 'G', 'A')).toEqual({
      inPlayer: bench,
      outPlayer: base.players[0],
      counts: true,
    });
    expect(substitution(current, 1, roster, court, 'M', 'L')).toEqual({
      inPlayer: secondLibero,
      outPlayer: libero,
      counts: false,
    });
    expect(substitution({ ...current, activeRosterIds: undefined }, 1, roster, court, 'L', 'A')?.counts).toBe(false);
    const swapped = appendMatchEvent(current, {
      kind: 'sub',
      id: 'libero-swap',
      set: 1,
      inId: 'M',
      outId: 'L',
      counts: false,
      timestamp: 3100,
    });
    const subbed = appendMatchEvent(swapped, {
      kind: 'sub',
      id: 'substitution',
      set: 1,
      inId: 'G',
      outId: 'A',
      counts: true,
      timestamp: 3200,
    });
    const rotated = appendMatchEvent(subbed, { kind: 'rotate', id: 'rotation', set: 1, delta: 1, timestamp: 3300 });
    expect(courtState(rotated, 1)).toMatchObject({
      positions: ['B', 'C', 'D', 'E', 'F', 'G'],
      display: ['B', 'C', 'D', 'E', 'M', 'G'],
    });
    expect(rotated.events.map((e) => e.id)).toEqual(['libero-swap', 'substitution', 'rotation']);
    expect(current.events).toEqual([]);
  });

  it('limits legacy number correction to the matching unknown slot and set', () => {
    const unknown: OppAttackEvent = {
      kind: 'oppAttack',
      id: 'attack',
      rallyId: 'old',
      set: 1,
      slot: 1,
      num: '?',
      cat: 'OH',
      rot: 1,
      code: 'play',
      timestamp: 1500,
    };
    const known = { ...unknown, id: 'known', num: '19' };
    const otherSet = { ...unknown, id: 'other-set', set: 2 };
    const otherSlot = { ...unknown, id: 'other-slot', slot: 2 };
    const before = makeGame([unknown, known, otherSet, otherSlot]);
    const correction: OppSubEvent = {
      kind: 'oppSub',
      id: 'correction',
      set: 1,
      slot: 1,
      num: '22',
      role: 'OH',
      fix: true,
      timestamp: 2000,
    };
    const corrected = applyOpponentEvent(before, correction);
    expect(corrected.events).toEqual([{ ...unknown, num: '22' }, known, otherSet, otherSlot, correction]);
    expect(corrected.events[1]).toBe(known);
    expect(corrected.events.at(-1)).toBe(correction);
    expect(before.events[0].kind === 'oppAttack' && before.events[0].num).toBe('?');
    const knownRoster = { ...before, oppRoster: [{ id: 'o22', name: '', number: '22', role: 'outside' as const }] };
    expect(applyOpponentEvent(knownRoster, correction)).toBe(knownRoster);
    const rotation = { kind: 'oppRotate', id: 'opponent-rotation', set: 1, delta: 1, timestamp: 4000 } as const;
    expect(applyOpponentEvent(knownRoster, rotation).events.at(-1)).toBe(rotation);
  });
});

function atScore(own: number, opponent: number, history: GameState['setHistory'] = []): GameState {
  const set = history.length + 1;
  const state = makeGame([
    ...Array.from({ length: own }, (_, i) => point(`own-${i}`, 'own', set)),
    ...Array.from({ length: opponent }, (_, i) => point(`opp-${i}`, 'opponent', set)),
  ]);
  return {
    ...state,
    matchId: 'synthetic',
    setHistory: history,
    sets: {
      own: history.filter((result) => result.own > result.opponent).length,
      opponent: history.filter((result) => result.opponent > result.own).length,
    },
    lineups: { [set]: state.lineups[1] },
  };
}

describe('Set completion candidates', () => {
  it('IDS-165 restores the last tap of a rally without duplicating previous actions', () => {
    const before = atScore(24, 21);
    const firstTouch = { ...attack('first', 'play'), rallyId: 'rally' };
    const snapshot = { ...pending, actions: [firstTouch] };
    const atEnd = commitRally(before, [firstTouch, event], 'rally', snapshot);
    const confirmed = finishSet(atEnd, 'own', { matchId: 'synthetic', set: 1 }, { own: 25, opponent: 21 });
    const restored = reopenSet(confirmed);
    if (typeof restored === 'string') throw Error(restored);
    expect(restored.sets).toEqual({ own: 0, opponent: 0 });
    expect(reopenPoint(restored, before.players)).toMatchObject({
      events: before.events,
      pending: snapshot,
      lastRally: null,
    });
    expect(confirmed.events).toHaveLength(47);
    const legacy = { ...atEnd, lastRally: null };
    expect(reopenPoint(legacy, before.players)).toBe(legacy);
  });

  const first = { matchId: 'synthetic', set: 1 };
  const firstFour = [
    { own: 25, opponent: 23 },
    { own: 20, opponent: 25 },
    { own: 25, opponent: 20 },
    { own: 23, opponent: 25 },
  ];

  it.each([
    [25, 23],
    [28, 26],
  ])('automatically completes %i:%i with a two-point lead', (own, opponent) => {
    const score = { own, opponent };
    const state = { ...atScore(own, opponent), pending };
    const next = finishSet(state, 'own', first, score);
    expect(next.setHistory).toEqual([score]);
    expect(next.sets).toEqual({ own: 1, opponent: 0 });
    expect(next.events).toBe(state.events);
    expect(next.templateLineup).toBe(state.lineups[1]);
    expect(next.pending).toBeNull();
    expect(finishSet(next, 'own', first, score)).toBe(next);
  });

  it('rejects stale match, one-point lead, ties and awarding the trailing side', () => {
    const near = atScore(25, 24);
    expect(finishSet(near, 'own', first, { own: 25, opponent: 24 })).toBe(near);
    const tied = atScore(10, 10);
    expect(finishSet(tied, 'own', first, { own: 10, opponent: 10 })).toBe(tied);
    const early = atScore(10, 8);
    expect(finishSet(early, 'opponent', first, { own: 10, opponent: 8 })).toBe(early);
    expect(finishSet(early, 'own', { ...first, matchId: 'other' }, { own: 10, opponent: 8 })).toBe(early);
    expect(finishSet(early, 'own', first, { own: 10, opponent: 8 })).toBe(early);
    expect(finishSet(early, 'own', first, { own: 25, opponent: 8 })).toBe(early);
  });

  it('finishes at 13:15 in set five and prevents reopening the completed match', () => {
    const fifth = atScore(13, 15, firstFour);
    const next = finishSet(fifth, 'opponent', { ...first, set: 5 }, { own: 13, opponent: 15 });
    expect(next.sets).toEqual({ own: 2, opponent: 3 });
    expect(next.setHistory).toEqual([...firstFour, { own: 13, opponent: 15 }]);
    expect(reopenSet(next)).toBe(next);
    const inBreak = finishSet(atScore(25, 21), 'own', first, { own: 25, opponent: 21 });
    expect(reopenSet({ ...inBreak, activeRosterIds: ['B', 'C', 'D', 'E', 'F'] })).toBe('inactive-player');
    const noHistory = makeGame();
    expect(reopenSet(noHistory)).toBe(noHistory);
  });
});
