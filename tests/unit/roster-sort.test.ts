import { describe, expect, it } from 'vitest';
import type { Player } from '../../src/contracts/lineup';
import { sortRosterRows } from '../../src/features/roster/rosterSort';
import { defaultLineup } from '../../src/domain/lineup/court';
import { makeGame } from '../fixtures/game';

function player(id: string, number: string): Player {
  return { id, number, name: id, role: 'outside' };
}

const ids = (players: readonly Player[], locked?: ReadonlyMap<string, string>) =>
  sortRosterRows(players, locked).map((row) => row.player.id);

describe('IDS-80 roster number sorting', () => {
  it('sorts numerically, not lexicographically', () => {
    expect(ids([player('A', '10'), player('B', '2')])).toEqual(['B', 'A']);
  });

  it('places missing and invalid numbers last', () => {
    expect(
      ids([player('A', ''), player('B', '10'), player('C', 'invalid'), player('D', '2'), player('E', ' ')]),
    ).toEqual(['D', 'B', 'A', 'C', 'E']);
  });

  it('supports zero and stable equivalent numbers', () => {
    expect(ids([player('A', '05'), player('B', '5'), player('C', '0'), player('D', '05')])).toEqual([
      'C',
      'A',
      'B',
      'D',
    ]);
  });

  it('keeps a new player in place while editing', () => {
    const players = [player('A', '2'), player('B', '7'), player('C', '12'), player('D', '5')];
    expect(ids(players, new Map([['D', '']]))).toEqual(['A', 'B', 'C', 'D']);
    expect(ids(players)).toEqual(['A', 'D', 'B', 'C']);
  });

  it('keeps an existing player in place until the lock is released', () => {
    const players = [player('A', '2'), player('B', '7'), player('C', '3')];
    expect(ids(players, new Map([['C', '12']]))).toEqual(['A', 'B', 'C']);
    expect(ids(players)).toEqual(['A', 'C', 'B']);
  });

  it('moves a cleared number to the end after editing', () => {
    const players = [player('A', ''), player('B', '7')];
    expect(ids(players, new Map([['A', '2']]))).toEqual(['A', 'B']);
    expect(ids(players)).toEqual(['B', 'A']);
  });

  it('handles overlapping edit locks by player identity', () => {
    const players = [player('A', '12'), player('B', '1'), player('C', '7')];
    expect(
      ids(
        players,
        new Map([
          ['A', '2'],
          ['B', '10'],
        ]),
      ),
    ).toEqual(['A', 'C', 'B']);
    expect(ids(players, new Map([['B', '10']]))).toEqual(['C', 'B', 'A']);
  });

  it('preserves original indexes, objects and roster order', () => {
    const a = { ...player('A', '10'), slot: 1 };
    const b = { ...player('B', '2'), slot: 2 };
    const players = [a, b];
    Object.freeze(a);
    Object.freeze(b);
    Object.freeze(players);

    const rows = sortRosterRows(players);
    expect(rows.map((r) => r.originalIndex)).toEqual([1, 0]);
    expect(rows[0].player).toBe(b);
    expect(rows[1].player).toBe(a);
    expect(players).toEqual([a, b]);
  });

  it('does not change default libero selection', () => {
    const players: Player[] = [
      { ...player('L1', '12'), role: 'libero' },
      { ...player('L2', '2'), role: 'libero' },
    ];
    const state = { ...makeGame(), players, lineups: {} };

    expect(ids(players)).toEqual(['L2', 'L1']);
    expect(defaultLineup(state, 1).liberoId).toBe('L1');
    expect(defaultLineup(state, 1).libero2Id).toBe('L2');
  });
});
