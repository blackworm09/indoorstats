import { describe, expect, it } from 'vitest';
import { attackBreakdown } from '../../src/analysis';
import { sortAttackRows } from '../../src/attackReportSort';
import { attack, makeGame } from '../fixtures/game';

function fixture() {
  const events = [
    ...Array.from({ length: 5 }, (_, i) => ({ ...attack('a' + i, 'kill'), playerId: 'A' })),
    ...Array.from({ length: 5 }, (_, i) => ({ ...attack('b' + i, 'play'), playerId: 'B' })),
    { ...attack('c', 'kill'), playerId: 'C' },
    { ...attack('d', 'err', null, 2), playerId: 'D' },
    { ...attack('e', 'kill'), playerId: 'E' },
    { ...attack('f', 'play'), playerId: 'F' },
    { ...attack('g', 'kill'), playerId: 'missing' },
  ];
  const state = makeGame(events);
  state.players = [
    { id: 'A', name: 'Zoe', number: '10', role: 'middle' },
    { id: 'B', name: 'Anna', number: '2', role: 'outside' },
    { id: 'C', name: 'Clara', number: '02', role: 'middle' },
    { id: 'D', name: 'Dora', number: '', role: 'outside' },
    { id: 'E', name: 'Eva', number: 'bad', role: 'setter' },
    { id: 'F', name: '', number: '5', role: 'libero' },
  ];
  return state;
}

describe('IDS-92 attack report sorting', () => {
  it('puts the most attempts first', () => {
    const line = (att: number) => ({ att, kills: 0, neg: 0, eff: 0 });
    const rows = [
      { id: 'a', name: '', line: line(2) },
      { id: 'b', name: '', line: line(9) },
    ];
    expect(sortAttackRows(rows, [], 'attempts', false, 'en').map((row) => row.id)).toEqual(['b', 'a']);
  });

  it('sorts numerically, keeps team first and handles duplicate or missing numbers', () => {
    const state = fixture();
    const rows = attackBreakdown(state, null);
    const result = sortAttackRows(rows, state.players, 'number', false, 'de');
    expect(result.map((r) => r.id)).toEqual(['team', 'B', 'C', 'F', 'A', 'D', 'E', 'missing']);
    expect(result.find((r) => r.id === 'F')).toMatchObject({ number: '5', displayName: '–' });
    expect(result.find((r) => r.id === 'missing')).toMatchObject({ number: '', role: undefined });
  });

  it('sorts full names alphabetically and groups independently by role', () => {
    const state = fixture();
    const rows = attackBreakdown(state, null);
    expect(sortAttackRows(rows, state.players, 'name', false, 'en').map((r) => r.id)).toEqual([
      'team',
      'B',
      'C',
      'D',
      'E',
      'A',
      'F',
      'missing',
    ]);
    const result = sortAttackRows(rows, state.players, 'name', true, 'en');
    expect(result.map((r) => r.id)).toEqual(['team', 'B', 'D', 'C', 'A', 'E', 'F', 'missing']);
    expect(sortAttackRows(rows, state.players, 'number', true, 'en').map((r) => r.id)).toEqual([
      'team',
      'B',
      'D',
      'C',
      'A',
      'E',
      'F',
      'missing',
    ]);
  });

  it('preserves qualified efficiency ranking and every statistic', () => {
    const state = fixture();
    const rows = attackBreakdown(state, null);
    const result = sortAttackRows(rows, state.players, 'efficiency', false, 'en');
    expect(result.map((r) => r.id).slice(0, 3)).toEqual(['team', 'A', 'B']);
    expect(result.map((r) => r.id)).toEqual(rows.map((r) => r.id));
    expect(sortAttackRows(rows, state.players, 'efficiency', true, 'en').map((r) => r.id)).toEqual([
      'team',
      'B',
      'D',
      'A',
      'C',
      'E',
      'F',
      'missing',
    ]);
    for (const row of result) {
      expect(row).toMatchObject(rows.find((original) => original.id === row.id)!);
    }
    expect(rows.map((r) => r.id).slice(0, 3)).toEqual(['team', 'A', 'B']);
  });

  it('uses only rows in the selected set and preserves empty results', () => {
    const state = fixture();
    expect(sortAttackRows(attackBreakdown(state, 2), state.players, 'number', true, 'de').map((r) => r.id)).toEqual([
      'team',
      'D',
    ]);
    expect(sortAttackRows(attackBreakdown(state, 3), state.players, 'number', false, 'de')).toEqual([]);
  });
});
