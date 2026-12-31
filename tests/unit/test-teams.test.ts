import { describe, expect, it } from 'vitest';
import { validOpponentRoster } from '../../src/domain/roster/opponentRoster';
import { validateRoster, validRosterIdentities } from '../../src/domain/roster/roster';
import { createTestTeams, withTestTeams } from '../../src/infrastructure/persistence/testTeams';
import { negativeTestRosters } from '../fixtures/testTeams';

describe('IDS-134 R5 synthetic test teams', () => {
  it('creates three repeatable, independent, valid templates with the specified players', () => {
    const teams = createTestTeams();
    const [standard, numbers, boundaries] = teams;
    expect(teams.map((team) => team.name)).toEqual(['TEST – Standard', 'TEST – Nummernkader', 'TEST – Grenzfälle']);
    expect(teams.map((team) => team.players.length)).toEqual([12, 14, 18]);
    expect(teams.filter((team) => team.isDefault)).toEqual([standard]);
    expect(new Set(teams.map((team) => team.id)).size).toBe(3);
    expect(new Set(teams.flatMap((team) => team.players.map((player) => player.id))).size).toBe(44);
    for (const team of teams) {
      expect(validateRoster(team.players).valid && validRosterIdentities(team.players)).toBe(true);
      expect(validOpponentRoster(team.players)).toBe(true);
    }
    expect(
      Object.fromEntries(
        ['outside', 'middle', 'opposite', 'setter', 'libero'].map((role) => [
          role,
          standard.players.filter((player) => player.role === role).length,
        ]),
      ),
    ).toEqual({
      outside: 3,
      middle: 3,
      opposite: 2,
      setter: 2,
      libero: 2,
    });
    expect(standard.players.every((player) => player.name)).toBe(true);
    expect(numbers.players.every((player) => player.name === '')).toBe(true);
    expect(numbers.players.map((player) => Number(player.number))).not.toEqual(
      numbers.players.map((player) => Number(player.number)).sort((a, b) => a - b),
    );
    expect(boundaries.players.some((player) => player.name === '')).toBe(true);
    expect(boundaries.players.some((player) => player.name.length <= 2 && player.name.length > 0)).toBe(true);
    expect(boundaries.players.some((player) => player.name.length > 25 && /[äöü]/i.test(player.name))).toBe(true);
    expect(
      [numbers, boundaries].map((team) => team.players.filter((player) => player.role === 'libero').length),
    ).toEqual([2, 2]);
    expect(createTestTeams()).toEqual(teams);
    standard.players[0].name = 'Changed';
    expect(createTestTeams()[0].players[0].name).toBe('Mara Fink');
  });

  it('adds only missing IDs, preserves edited entries and assigns the default only in an empty list', () => {
    const [standard, numbers] = createTestTeams();
    const existing = { id: 'existing', name: 'Existing default', isDefault: true, players: [], subLimit: 8 };
    const edited = { ...numbers, name: 'Edited test team', players: numbers.players.slice(1) };
    const loaded = withTestTeams([existing, edited])!;
    expect(loaded).toHaveLength(4);
    expect(loaded[0]).toBe(existing);
    expect(loaded[1]).toBe(edited);
    expect(loaded.filter((team) => team.isDefault)).toEqual([existing]);
    expect(withTestTeams(loaded)).toBe(loaded);
    expect(withTestTeams([])?.filter((team) => team.isDefault)).toEqual([standard]);
    expect(withTestTeams([{ ...existing, isDefault: false }])?.some((team) => team.isDefault)).toBe(false);
    expect(withTestTeams([existing, existing])).toBeNull();
    expect(withTestTeams([{ ...existing, players: [standard.players[0]] }])).toBeNull();
  });

  it.each(Object.entries(negativeTestRosters()))(
    'rejects the isolated %s variant for the opponent match roster',
    (_, roster) => {
      expect(validOpponentRoster(roster)).toBe(false);
    },
  );
});
