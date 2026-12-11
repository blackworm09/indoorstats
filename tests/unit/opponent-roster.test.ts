import { describe, expect, it } from 'vitest';
import { makeGame } from '../fixtures/game';
import { oppCourt } from '../../src/opp';
import {
  opponentBank,
  opponentLiberoSwap,
  validOpponentRoster,
  validOpponentLineup,
  validOpponentRosterEvent,
} from '../../src/opponentRoster';
import type {
  OpponentRosterPlayer,
  OppSubEvent,
  OppLiberoEvent,
  Role,
} from '../../src/types';

const player = (number: string, role: Role): OpponentRosterPlayer => ({
  id: `opp-${number}`, number, name: '', role,
});

function setup() {
  const state = makeGame();
  state.lineups[1].firstServe = 'own';
  state.oppScout = true;
  state.oppRoster = [
    player('1', 'setter'),
    player('2', 'outside'),
    player('3', 'middle'),
    player('4', 'opposite'),
    player('5', 'outside'),
    player('6', 'middle'),
    player('18', 'outside'),
    player('19', 'middle'),
    player('12', 'libero'),
    player('14', 'libero'),
  ];
  state.oppLineups = {
    1: {
      nums: ['1', '2', '3', '4', '5', '6'],
      roles: ['S', 'OH', 'MB', 'OPP', 'OH', 'MB'],
      libero: { mode: 'two', rec: '12', def: '14', replaces: [5] },
    },
  };
  return state;
}

const sub = (num: string, id: string): OppSubEvent => ({
  kind: 'oppSub', id, set: 1, slot: 4,
  num, role: 'OH', timestamp: 1000,
});

describe('IDS-8 OR04-06: opponent roster', () => {
  it('accepts a valid roster and rejects invalid identities', () => {
    const s = setup();
    const roster = s.oppRoster!;
    expect(validOpponentRoster(roster)).toBe(true);
    expect(validOpponentLineup(s.oppLineups![1], roster)).toBe(true);

    expect(validOpponentRoster([
      ...roster, player('05', 'outside'),
    ])).toBe(false);

    expect(validOpponentRoster([
      ...roster, player('', 'middle'),
    ])).toBe(false);
  });

  it('supports a substitution and return after rotation', () => {
    const s = setup();
    const roster = s.oppRoster!;
    const before = oppCourt(s, 1);

    expect(opponentBank(before, roster, 4).map(p => p.number))
      .toEqual(['18', '19']);

    const first = sub('18', 'sub-1');
    expect(validOpponentRosterEvent(before, roster, first)).toBe(true);
    s.events.push(first);
    s.events.push({
      kind: 'oppRotate', id: 'rotation', set: 1,
      delta: 1, timestamp: 2000,
    });

    const rotated = oppCourt(s, 1);
    expect(rotated.posSlot).toEqual([1, 2, 3, 4, 5, 0]);
    expect(rotated.nums[4]).toBe('18');
    expect(opponentBank(rotated, roster, 4).map(p => p.number))
      .toEqual(['5', '19']);

    const back = { ...sub('5', 'sub-2'), timestamp: 3000 };
    expect(validOpponentRosterEvent(rotated, roster, back)).toBe(true);
    s.events.push(back);

    expect(oppCourt(s, 1).nums[4]).toBe('5');
    expect(oppCourt(s, 1, 2).nums[4]).toBe('18');
    expect(oppCourt(s, 1, 0).nums[4]).toBe('5');
    expect(s.oppLineups![1].nums[4]).toBe('5');
    expect(s.oppRoster).toHaveLength(10);
  });

  it('rejects occupied, unknown or invalid substitution targets', () => {
    const s = setup();
    const c = oppCourt(s, 1);
    for (const number of ['2', '5', '12', '99']) {
      expect(validOpponentRosterEvent(
        c, s.oppRoster!, sub(number, `invalid-${number}`)
      )).toBe(false);
    }
    expect(validOpponentRosterEvent(
      c, s.oppRoster!, { ...sub('18', 'wrong-role'), role: 'MB' }
    )).toBe(false);
    expect(validOpponentRosterEvent(
      c, s.oppRoster!, { ...sub('18', 'fix'), fix: true }
    )).toBe(false);
  });

  it('swaps the two liberos without replacing a base player', () => {
    const s = setup();
    const c = oppCourt(s, 1);
    expect(c.liberoNum).toBe('12');
    expect(c.liberoPos).toBe(6);

    const swap = opponentLiberoSwap(c, player('14', 'libero'));
    expect(swap).toEqual({
      mode: 'two', rec: '14', def: '12', replaces: [5],
    });
    if (!swap) throw new Error('Missing libero swap');

    const event: OppLiberoEvent = {
      kind: 'oppLibero', id: 'lib-swap',
      set: 1, timestamp: 1000, libero: swap,
    };
    expect(validOpponentRosterEvent(c, s.oppRoster!, event)).toBe(true);
    s.events.push(event);

    expect(oppCourt(s, 1).liberoNum).toBe('14');
    expect(oppCourt(s, 1).nums).toEqual(c.nums);
    expect(oppCourt(s, 1, 0).liberoNum).toBe('12');
  });

  it('accepts a newly added libero and preserves the other phase', () => {
    const s = setup();
    const added = player('16', 'libero');
    s.oppRoster!.push(added);
    expect(validOpponentRoster(s.oppRoster!)).toBe(true);

    const c = oppCourt(s, 1);
    const swap = opponentLiberoSwap(c, added);
    expect(swap).toEqual({
      mode: 'two', rec: '16', def: '14', replaces: [5],
    });
    expect(opponentLiberoSwap(c, player('18', 'outside'))).toBeNull();
    expect(opponentLiberoSwap(c, player('12', 'libero'))).toBeNull();
    expect(s.events).toHaveLength(0);
  });
});