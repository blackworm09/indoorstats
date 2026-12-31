import { describe, expect, it } from 'vitest';
import { attackBreakdown } from '../../src/application/analysis/analysis';
import { sortAttackRows } from '../../src/application/analysis/attackReportSort';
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
    expect(sortAttackRows(rows, [], 'attempts', 'en').map((row) => row.id)).toEqual(['b', 'a']);
  });

  it('sorts numerically, keeps team first and handles duplicate or missing numbers', () => {
    const state = fixture();
    const rows = attackBreakdown(state, null);
    const result = sortAttackRows(rows, state.players, 'number', 'de');
    expect(result.map((r) => r.id)).toEqual(['team', 'B', 'C', 'F', 'A', 'D', 'E', 'missing']);
    expect(result.find((r) => r.id === 'F')).toMatchObject({ number: '5', displayName: '–' });
    expect(result.find((r) => r.id === 'missing')).toMatchObject({ number: '' });
  });

  it('sorts full names alphabetically', () => {
    const state = fixture();
    const rows = attackBreakdown(state, null);
    expect(sortAttackRows(rows, state.players, 'name', 'en').map((r) => r.id)).toEqual([
      'team',
      'B',
      'C',
      'D',
      'E',
      'A',
      'F',
      'missing',
    ]);
  });

  it('preserves qualified efficiency ranking and every statistic', () => {
    const state = fixture();
    const rows = attackBreakdown(state, null);
    const result = sortAttackRows(rows, state.players, 'efficiency', 'en');
    expect(result.map((r) => r.id).slice(0, 3)).toEqual(['team', 'A', 'B']);
    expect(result.map((r) => r.id)).toEqual(rows.map((r) => r.id));
    for (const row of result) {
      expect(row).toMatchObject(rows.find((original) => original.id === row.id)!);
    }
    expect(rows.map((r) => r.id).slice(0, 3)).toEqual(['team', 'A', 'B']);
  });

  it('uses only rows in the selected set and preserves empty results', () => {
    const state = fixture();
    expect(sortAttackRows(attackBreakdown(state, 2), state.players, 'number', 'de').map((r) => r.id)).toEqual([
      'team',
      'D',
    ]);
    expect(sortAttackRows(attackBreakdown(state, 3), state.players, 'number', 'de')).toEqual([]);
  });
});
