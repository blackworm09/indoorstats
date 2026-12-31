import { describe, expect, it } from 'vitest';
import { courtState, pointLog } from '../../src/domain/lineup/court';
import { emptyOppLineup, oppAtRotation, oppCourt } from '../../src/domain/lineup/opponentCourt';
import { rotateSlots } from '../../src/domain/lineup/rotation';
import { rotateOppLineup } from '../../src/domain/lineup/opponentCourt';
import { makeGame, point, attack } from '../fixtures/game';
import { liberoPosition, needsLiberoRest } from '../../src/domain/lineup/liberoCoverage';

describe('IDS-167 shared court rules', () => {
  it('keeps slot zero and distinguishes an empty identity from the server at P1', () => {
    const slots = [0, 1, 2, 3, 4, 5];
    expect(liberoPosition(slots, [4, 5, 0], false)).toBe(1);
    expect(liberoPosition(slots, [4, 5, 0], true)).toBe(6);
    expect(liberoPosition(slots, [0, 2], true)).toBeNull();
    expect(liberoPosition(['', 'B', 'C', 'D', 'E', null], ['', 'E'], false)).toBe(5);
  });

  it('requires two different known players for a libero rest', () => {
    expect(needsLiberoRest('A', 'B')).toBe(true);
    expect(needsLiberoRest('11', '11')).toBe(false);
    expect(needsLiberoRest(null, '1')).toBe(false);
    expect(needsLiberoRest('2', '')).toBe(false);
  });

  it('does not infer a side-out from unknown service on either court', () => {
    for (const winner of ['own', 'opponent'] as const) {
      const state = makeGame([point('first', winner)]);
      state.lineups[1].firstServe = null;
      state.oppLineups = { 1: { ...emptyOppLineup(), capture: { kind: 'start' } } };
      expect(courtState(state, 1).positions).toEqual(['A', 'B', 'C', 'D', 'E', 'F']);
      expect(oppCourt(state, 1).posSlot).toEqual([0, 1, 2, 3, 4, 5]);
      expect(pointLog(state)[0]).toMatchObject({ serving: null, winner, rotation: 1 });
    }
  });
});

// IDS-41 T03: rotation on gaining service.
describe('court rotation', () => {
  it('starts in the configured lineup', () => {
    const court = courtState(makeGame(), 1);

    expect(court.positions).toEqual(['A', 'B', 'C', 'D', 'E', 'F']);
    expect(court.serving).toBe('opponent');
  });

  it('rotates one position when winning a side-out', () => {
    const court = courtState(makeGame([point('p1', 'own')]), 1);

    expect(court.positions).toEqual(['B', 'C', 'D', 'E', 'F', 'A']);
    expect(court.serving).toBe('own');
  });

  it('does not rotate again on a point with own service', () => {
    const court = courtState(makeGame([point('p1', 'own'), point('p2', 'own')]), 1);

    expect(court.positions).toEqual(['B', 'C', 'D', 'E', 'F', 'A']);
    expect(court.serving).toBe('own');
  });

  it('rotates on a scoring stat event and retains rotation on the next own point', () => {
    const first = attack('a1', 'kill', 'own');
    const next = attack('a2', 'kill', 'own');

    const sideOut = courtState(makeGame([first]), 1);

    expect(sideOut.positions).toEqual(['B', 'C', 'D', 'E', 'F', 'A']);
    expect(sideOut.serving).toBe('own');

    const following = courtState(makeGame([first, next]), 1);

    expect(following.positions).toEqual(['B', 'C', 'D', 'E', 'F', 'A']);
    expect(following.serving).toBe('own');
  });
});

describe('IDS-173 C6b shared rotation contract', () => {
  it('preserves direction, wrapping, identity order and a fresh result', () => {
    const slots = Object.freeze(['A', 'B', 'C', 'D', 'E', 'F']);
    const forward = ['B', 'C', 'D', 'E', 'F', 'A'];
    const backward = ['F', 'A', 'B', 'C', 'D', 'E'];
    expect(rotateSlots(slots, 1)).toEqual(forward);
    expect(rotateSlots(slots, -1)).toEqual(backward);
    expect(rotateSlots(slots, 7)).toEqual(forward);
    expect(rotateSlots(slots, -7)).toEqual(backward);
    for (const delta of [0, 6, -6]) {
      const result = rotateSlots(slots, delta);
      expect(result).toEqual(['A', 'B', 'C', 'D', 'E', 'F']);
      expect(result).not.toBe(slots);
    }
    expect(rotateSlots(rotateSlots(slots, 1), 1)).toEqual(['C', 'D', 'E', 'F', 'A', 'B']);
    expect(rotateSlots(rotateSlots(slots, 1), -1)).toEqual(slots);
    expect(slots).toEqual(['A', 'B', 'C', 'D', 'E', 'F']);
  });

  it('keeps number slots and null occupants without conversion', () => {
    expect(rotateSlots([0, 1, 2, 3, 4, 5], -2)).toEqual([4, 5, 0, 1, 2, 3]);
    const partial = Object.freeze(['A', null, 'C', null, 'E', 'F']);
    expect(rotateSlots(partial, 1)).toEqual([null, 'C', null, 'E', 'F', 'A']);
    expect(partial).toEqual(['A', null, 'C', null, 'E', 'F']);
  });

  it('characterizes non-six-slot and sparse legacy arrays without repairing them', () => {
    expect(rotateSlots([], 1)).toEqual([]);
    expect(rotateSlots(['A', 'B'], 1)).toEqual(['B', undefined]);
    expect(rotateSlots(['A', 'B', 'C', 'D', 'E', 'F', 'G'], 1)).toEqual(['B', 'C', 'D', 'E', 'F', 'A', 'B']);
    const sparse = new Array<string | null>(6);
    sparse[0] = 'A';
    sparse[2] = null;
    const result = rotateSlots(sparse, 1);
    expect(result.length).toBe(6);
    expect(Object.keys(result)).toEqual(['0', '2']);
    expect(result[0]).toBeUndefined();
    expect(result[2]).toBeUndefined();
    expect(Object.keys(sparse)).toEqual(['0', '2']);
  });

  it('characterizes invalid legacy deltas without inventing a valid rotation', () => {
    const slots = [0, 1, 2, 3, 4, 5];
    for (const delta of [0.5, -0.5, NaN, Infinity, -Infinity]) {
      expect(rotateSlots(slots, delta)).toEqual([undefined, undefined, undefined, undefined, undefined, undefined]);
    }
  });

  it('keeps own manual rotation, side-outs, libero and pre-point log distinct', () => {
    const state = makeGame([
      { kind: 'rotate', id: 'manual', set: 1, delta: -1, timestamp: 1000 },
      point('own-first', 'own'),
      point('own-next', 'own'),
      point('opp', 'opponent'),
      point('own-again', 'own'),
    ]);
    state.players.push({ id: 'L', name: 'L', number: '7', role: 'libero' });
    state.lineups[1] = { ...state.lineups[1], liberoId: 'L', liberoReplaces: ['E'] };
    expect(courtState(state, 1, 1)).toMatchObject({
      positions: ['F', 'A', 'B', 'C', 'D', 'E'],
      display: ['F', 'A', 'B', 'C', 'D', 'L'],
      rotation: 2,
      serving: 'opponent',
      liberoSlot: 6,
    });
    expect(courtState(state, 1, 2)).toMatchObject({
      positions: ['A', 'B', 'C', 'D', 'E', 'F'],
      display: ['A', 'B', 'C', 'D', 'L', 'F'],
      rotation: 1,
      serving: 'own',
      liberoSlot: 5,
    });
    expect(courtState(state, 1)).toMatchObject({
      positions: ['B', 'C', 'D', 'E', 'F', 'A'],
      display: ['B', 'C', 'D', 'E', 'F', 'A'],
      rotation: 6,
      serving: 'own',
      liberoSlot: null,
    });
    expect(pointLog(state)).toEqual([
      { set: 1, rotation: 2, serving: 'opponent', winner: 'own' },
      { set: 1, rotation: 1, serving: 'own', winner: 'own' },
      { set: 1, rotation: 1, serving: 'own', winner: 'opponent' },
      { set: 1, rotation: 1, serving: 'opponent', winner: 'own' },
    ]);
    expect(state.lineups[1].positions).toEqual(['A', 'B', 'C', 'D', 'E', 'F']);
  });

  it('keeps captured opponent slots, offset, manual rotation and libero phase', () => {
    const state = makeGame([
      point('anchor', 'own'),
      { kind: 'oppRotate', id: 'manual', set: 1, delta: -1, timestamp: 1000 },
      point('side-out', 'opponent'),
    ]);
    state.oppLineups = {
      1: {
        nums: ['1', '2', '3', '4', '5', '6'],
        roles: ['S', 'OH', 'MB', 'OPP', 'OH', 'MB'],
        libero: { mode: 'two', rec: '7', def: '8', replaces: [1] },
        capture: { kind: 'current', afterEventId: 'anchor', at: 1000, positionOffset: 2 },
      },
    };
    expect(oppCourt(state, 1, 1)).toMatchObject({
      posSlot: [2, 3, 4, 5, 0, 1],
      serving: 'own',
      rotation: 5,
      liberoNum: '7',
      liberoPos: 6,
    });
    expect(oppCourt(state, 1, 2)).toMatchObject({
      posSlot: [1, 2, 3, 4, 5, 0],
      serving: 'own',
      rotation: 6,
      liberoNum: '7',
      liberoPos: 1,
    });
    expect(oppCourt(state, 1)).toMatchObject({
      posSlot: [2, 3, 4, 5, 0, 1],
      serving: 'opponent',
      rotation: 5,
      liberoNum: '8',
      liberoPos: 6,
      nums: ['1', '2', '3', '4', '5', '6'],
      roles: ['S', 'OH', 'MB', 'OPP', 'OH', 'MB'],
    });
    expect(state.oppLineups[1].capture).toEqual({
      kind: 'current',
      afterEventId: 'anchor',
      at: 1000,
      positionOffset: 2,
    });
  });

  it('keeps opponent target rotation and the no-setter reference fallback', () => {
    const state = makeGame();
    state.oppLineups = {
      1: {
        ...emptyOppLineup(),
        roles: ['S', 'OH', 'MB', 'OPP', 'OH', 'MB'],
      },
    };
    const court = oppCourt(state, 1);
    expect(oppAtRotation(court, 3)).toEqual([4, 5, 0, 1, 2, 3]);
    expect(oppAtRotation(court, 6)).toEqual([1, 2, 3, 4, 5, 0]);
    const noSetter = { ...court, roles: court.roles.map(() => 'OH' as const) };
    expect(oppAtRotation(noSetter, 3)).toBe(noSetter.posSlot);
  });

  it('does not rotate an unknown capture or invalid stored offset', () => {
    const state = makeGame([point('anchor', 'own')]);
    state.oppLineups = {
      1: {
        ...emptyOppLineup(),
        capture: { kind: 'current', afterEventId: 'missing', at: 1000, positionOffset: 2 },
      },
    };
    expect(oppCourt(state, 1)).toMatchObject({ has: false, posSlot: [0, 1, 2, 3, 4, 5], rotation: null });
    state.oppLineups[1].capture = { kind: 'current', afterEventId: 'anchor', at: 1000, positionOffset: 6 };
    expect(oppCourt(state, 1)).toMatchObject({ has: false, posSlot: [0, 1, 2, 3, 4, 5], rotation: null });
  });
});

describe('IDS-87 opponent starting rotation', () => {
  const lineup = {
    nums: ['1', '2', '3', '4', '5', '6'],
    roles: ['S', 'OH', 'MB', 'OPP', 'OH', 'MB'] as ('S' | 'OH' | 'MB' | 'OPP')[],
    libero: { mode: 'one' as const, rec: '10', def: '', replaces: [2, 5] },
  };

  it('moves everyone one spot and keeps the libero with the same two players', () => {
    const next = rotateOppLineup(lineup, 1);
    expect(next.nums).toEqual(['2', '3', '4', '5', '6', '1']); // P2 → P1, P1 → P6
    expect(next.roles.indexOf('S')).toBe(5);
    expect(next.libero.replaces.map((i) => next.nums[i])).toEqual(['3', '6']);
  });

  it('is undone by the opposite step and after six steps', () => {
    expect(rotateOppLineup(rotateOppLineup(lineup, 1), -1)).toEqual(lineup);
    expect([1, 1, 1, 1, 1, 1].reduce(rotateOppLineup, lineup)).toEqual(lineup);
  });
});
