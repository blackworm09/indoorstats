import { describe, expect, it } from 'vitest';
import { makeGame } from '../fixtures/game';
import { oppCourt } from '../../src/domain/lineup/opponentCourt';
import { validateRoster } from '../../src/domain/roster/roster';
import {
  opponentBank,
  opponentLiberoSwap,
  opponentStartingOrdinals,
  reconcileOpponentDraft,
  updateOpponentEditor,
  validOpponentRoster,
  validOpponentLineup,
  validOpponentRosterEvent,
} from '../../src/domain/roster/opponentRoster';
import type { OpponentRosterPlayer, OppRole, Role } from '../../src/contracts/lineup';
import type { OppSubEvent, OppLiberoEvent } from '../../src/contracts/events';

describe('IDS-134 R5 opponent starting labels', () => {
  const roles: OppRole[] = ['S', 'OH', 'MB', 'OPP', 'OH', 'MB'];
  const numbers = ['1', '2', '3', '4', '5', '6'];
  const libero = { mode: 'none' as const, rec: '', def: '', replaces: [] };
  const rotate = <T>(values: T[], steps: number) => values.slice(6 - steps).concat(values.slice(0, 6 - steps));

  it.each([0, 1, 2, 3, 4, 5])('labels the same roles with the setter at offset %i', (steps) => {
    const lineup = { nums: rotate(numbers, steps), roles: rotate(roles, steps), libero };
    const saved = structuredClone(lineup);
    expect(opponentStartingOrdinals(lineup)).toEqual(rotate([undefined, 1, 2, undefined, 2, 1], steps));
    expect(lineup).toEqual(saved);
  });

  it('omits ordinals for empty or mismatched slots and when no unique occupied setter is known', () => {
    const lineup = { nums: ['1', '', '3', '4', '5', '6'], roles: [...roles], libero };
    lineup.roles[5] = 'OH';
    expect(opponentStartingOrdinals(lineup)).toEqual([undefined, undefined, 2, undefined, 2, undefined]);
    for (const nums of [
      ['', ...numbers.slice(1)],
      ['?', ...numbers.slice(1)],
    ]) {
      expect(opponentStartingOrdinals({ ...lineup, nums })).toEqual(Array(6).fill(undefined));
    }
    lineup.roles[3] = 'S';
    expect(opponentStartingOrdinals(lineup)).toEqual(Array(6).fill(undefined));
  });
});

const player = (number: string, role: Role): OpponentRosterPlayer => ({
  id: `opp-${number}`,
  number,
  name: '',
  role,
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
  kind: 'oppSub',
  id,
  set: 1,
  slot: 4,
  num,
  role: 'OH',
  timestamp: 1000,
});

describe('IDS-8 OR04-06: opponent roster', () => {
  it('accepts a valid roster and rejects invalid identities', () => {
    const s = setup();
    const roster = s.oppRoster!;
    expect(validOpponentRoster(roster)).toBe(true);
    expect(validOpponentLineup(s.oppLineups![1], roster)).toBe(true);

    expect(validOpponentRoster([...roster, player('05', 'outside')])).toBe(false);

    expect(validOpponentRoster([...roster, player('', 'middle')])).toBe(false);
  });

  it('removes only stale setup references when selected opponent identities change', () => {
    const state = setup();
    const roster = state.oppRoster!;
    const lineup = state.oppLineups![1];
    const next = roster
      .filter((p) => p.number !== '1' && p.number !== '12')
      .map((p) => (p.number === '18' ? { ...p, number: '1' } : p));
    const checked = reconcileOpponentDraft(lineup, roster, next);
    expect(checked.nums).toEqual(['', '2', '3', '4', '5', '6']);
    expect(checked.libero).toEqual({ mode: 'one', rec: '14', def: '', replaces: [5] });
    expect(lineup.nums[0]).toBe('1');
    expect(lineup.libero.rec).toBe('12');
  });

  it('preserves the live opponent editor through an unrelated roster edit (IDS-146 B01)', () => {
    const { oppRoster: roster, oppLineups } = setup();
    const lineup = oppLineups![1];
    const editor = {
      lineup,
      slot: 2,
      number: '07',
      liberoNumber: '9',
      pending: null,
      phase: 'def' as const,
      reapplyReplacements: false,
    };
    const after = [...roster!, player('21', 'middle')];

    expect(updateOpponentEditor(editor, reconcileOpponentDraft(lineup, roster!, after), roster!, after)).toEqual(
      editor,
    );
  });

  it('clears only invalid opponent editor references after a roster edit (IDS-146 B01)', () => {
    const { oppRoster: roster, oppLineups } = setup();
    const lineup = oppLineups![1];
    const editor = {
      lineup,
      slot: null,
      number: '07',
      liberoNumber: '9',
      pending: '12',
      phase: 'def' as const,
      reapplyReplacements: true,
    };
    const after = roster!
      .filter((p) => p.number !== '3' && p.number !== '12')
      .map((p) => (p.number === '19' ? { ...p, number: '3' } : p));
    const updated = updateOpponentEditor(editor, reconcileOpponentDraft(lineup, roster!, after), roster!, after);

    expect(updated).toEqual({
      ...editor,
      slot: 2,
      pending: null,
      lineup: {
        ...lineup,
        nums: ['1', '2', '', '4', '5', '6'],
        libero: { mode: 'one', rec: '14', def: '', replaces: [5] },
      },
    });
    expect(updateOpponentEditor({ ...editor, slot: 4 }, updated.lineup, roster!, after).slot).toBe(4);
  });

  it('supports a substitution and return after rotation', () => {
    const s = setup();
    const roster = s.oppRoster!;
    const before = oppCourt(s, 1);

    expect(opponentBank(before, roster, 4).map((p) => p.number)).toEqual(['18', '19']);

    const first = sub('18', 'sub-1');
    expect(validOpponentRosterEvent(before, roster, first)).toBe(true);
    s.events.push(first);
    s.events.push({
      kind: 'oppRotate',
      id: 'rotation',
      set: 1,
      delta: 1,
      timestamp: 2000,
    });

    const rotated = oppCourt(s, 1);
    expect(rotated.posSlot).toEqual([1, 2, 3, 4, 5, 0]);
    expect(rotated.nums[4]).toBe('18');
    expect(opponentBank(rotated, roster, 4).map((p) => p.number)).toEqual(['5', '19']);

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
      expect(validOpponentRosterEvent(c, s.oppRoster!, sub(number, `invalid-${number}`))).toBe(false);
    }
    expect(validOpponentRosterEvent(c, s.oppRoster!, { ...sub('18', 'wrong-role'), role: 'MB' })).toBe(false);
    expect(validOpponentRosterEvent(c, s.oppRoster!, { ...sub('18', 'fix'), fix: true })).toBe(false);
  });

  it('swaps the two liberos without replacing a base player', () => {
    const s = setup();
    const c = oppCourt(s, 1);
    expect(c.liberoNum).toBe('12');
    expect(c.liberoPos).toBe(6);

    const swap = opponentLiberoSwap(c, player('14', 'libero'));
    expect(swap).toEqual({
      mode: 'two',
      rec: '14',
      def: '12',
      replaces: [5],
    });
    if (!swap) throw new Error('Missing libero swap');

    const event: OppLiberoEvent = {
      kind: 'oppLibero',
      id: 'lib-swap',
      set: 1,
      timestamp: 1000,
      libero: swap,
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
      mode: 'two',
      rec: '16',
      def: '14',
      replaces: [5],
    });
    expect(opponentLiberoSwap(c, player('18', 'outside'))).toBeNull();
    expect(opponentLiberoSwap(c, player('12', 'libero'))).toBeNull();
    expect(s.events).toHaveLength(0);
  });

  it('accepts live extensions from 14 to 18 while preserving the original lineup, IDs and events', () => {
    const state = setup();
    const original = state.oppRoster!;
    const extra = ['20', '21', '22', '23', '24', '25', '26', '27'].map((num) => player(num, 'outside'));
    const roster = [...original, ...extra.slice(0, 4)];
    state.events.push(sub('18', 'before-extension'));
    const events = state.events.slice();
    const lineup = state.oppLineups![1];
    for (const count of [14, 15, 18]) {
      const extended = [...roster, ...extra.slice(4, count - 10)];
      expect(extended).toHaveLength(count);
      expect(validOpponentRoster(extended)).toBe(true);
      expect(validOpponentLineup(lineup, extended)).toBe(true);
      expect(validateRoster(extended).valid).toBe(true);
      expect(extended.slice(0, original.length)).toEqual(original);
      expect(opponentBank(oppCourt(state, 1), extended, 4)).toContainEqual(extended.at(-1));
    }
    expect(state.events).toEqual(events);
    expect(validOpponentRoster([...roster, player('01', 'libero')])).toBe(false);
    expect(validOpponentRoster([...roster, player('x', 'libero')])).toBe(false);
    expect(validOpponentRoster([...roster, { ...player('40', 'libero'), id: roster[0].id }])).toBe(false);
    expect(validOpponentRoster([...roster, player('40', 'unknown' as Role)])).toBe(false);
    expect(validOpponentRoster(roster.map((p, index) => (index < 5 ? p : { ...p, role: 'libero' })))).toBe(false);
    expect(validOpponentLineup({ ...lineup, nums: ['1', '1', '3', '4', '5', '6'] }, roster)).toBe(false);
  });
});
