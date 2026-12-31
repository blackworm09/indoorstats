import { describe, expect, it } from 'vitest';
import { countRosterPlayers } from '../../src/domain/roster/roster';

const empty = () => ({ name: '', number: '' });

describe('IDS-81 roster count', () => {
  it('does not count empty roster slots', () => {
    expect(countRosterPlayers(Array.from({ length: 14 }, empty))).toBe(0);
  });

  it('counts a name or number, but never both twice', () => {
    expect(
      countRosterPlayers([
        { name: 'Player A', number: '' },
        { name: '', number: '5' },
        { name: 'Player C', number: '12' },
      ]),
    ).toBe(3);
  });

  it('ignores whitespace-only entries', () => {
    expect(countRosterPlayers([{ name: '   ', number: ' ' }, empty()])).toBe(0);
  });

  it.each([12, 14, 15])('returns the actual count of %i', (count) => {
    const players = Array.from({ length: count }, (_, i) => ({
      name: `Player ${i + 1}`,
      number: String(i + 1),
    }));
    expect(countRosterPlayers(players)).toBe(count);
  });

  it('reflects additions, edits and removals', () => {
    const players = [empty()];
    expect(countRosterPlayers(players)).toBe(0);
    players[0].number = '7';
    expect(countRosterPlayers(players)).toBe(1);
    players.push(empty());
    expect(countRosterPlayers(players)).toBe(1);
    players[1].name = 'Player B';
    expect(countRosterPlayers(players)).toBe(2);
    players.splice(0, 1);
    expect(countRosterPlayers(players)).toBe(1);
  });

  it('does not enforce unique numbers in this feature', () => {
    expect(
      countRosterPlayers([
        { name: 'Player A', number: '5' },
        { name: 'Player B', number: '5' },
      ]),
    ).toBe(2);
  });
});
