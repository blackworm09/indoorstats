import type { Team, Role } from '../../contracts/lineup';

type TestPlayer = [number: number, role: Role, name?: string];

function testTeam(id: string, name: string, players: TestPlayer[]): Team {
  return {
    id,
    name,
    subLimit: 8,
    players: players.map(([number, role, name = ''], index) => ({
      id: `${id}-player-${index + 1}`,
      number: String(number),
      role,
      name,
      slot: index + 1,
    })),
  };
}

// IDS-134 R5: fixed synthetic templates shared by team management and tests.
export function createTestTeams(): Team[] {
  return [
    {
      ...testTeam('is-test-standard', 'TEST – Standard', [
        [1, 'setter', 'Mara Fink'],
        [2, 'outside', 'Lina Dorn'],
        [3, 'middle', 'Nora Berg'],
        [4, 'opposite', 'Emma Grün'],
        [5, 'outside', 'Lea Stern'],
        [6, 'middle', 'Jana Stein'],
        [7, 'libero', 'Alma Roth'],
        [8, 'setter', 'Ida Kern'],
        [9, 'opposite', 'Mina Kurz'],
        [10, 'outside', 'Lara Wolf'],
        [11, 'middle', 'Ella Bach'],
        [12, 'libero', 'Nina Graf'],
      ]),
      isDefault: true,
    },
    testTeam('is-test-numbers', 'TEST – Nummernkader', [
      [17, 'setter'],
      [4, 'outside'],
      [8, 'libero'],
      [21, 'middle'],
      [2, 'opposite'],
      [13, 'outside'],
      [5, 'middle'],
      [32, 'outside'],
      [11, 'setter'],
      [3, 'libero'],
      [15, 'opposite'],
      [6, 'middle'],
      [10, 'outside'],
      [7, 'opposite'],
    ]),
    testTeam('is-test-boundaries', 'TEST – Grenzfälle', [
      [1, 'setter', 'Änne'],
      [2, 'outside', 'Jo'],
      [3, 'middle'],
      [4, 'opposite', 'Özlem Morgenstern'],
      [5, 'outside', 'Uta'],
      [6, 'middle', 'Käthe Sommerwiesen-Birkenfeld'],
      [7, 'libero', 'Mia'],
      [8, 'setter'],
      [9, 'opposite', 'Suse'],
      [10, 'outside', 'Éva'],
      [11, 'middle', 'Lüna Silberquell'],
      [12, 'libero'],
      [13, 'outside', 'Xi'],
      [14, 'opposite', 'Jule'],
      [15, 'middle'],
      [16, 'outside', 'Zoë'],
      [17, 'opposite', 'Hanna Wintergarten-Falkensteiner'],
      [18, 'setter', 'Lu'],
    ]),
  ];
}

export function withTestTeams(teams: Team[], allowDefault = true): Team[] | null {
  const teamIds = new Set(teams.map((team) => team.id));
  if (teamIds.size !== teams.length) return null;
  const missing = createTestTeams().filter((team) => !teamIds.has(team.id));
  if (!missing.length) return teams;

  const playerIds = new Set(teams.flatMap((team) => team.players.map((player) => player.id)));
  if (missing.some((team) => team.players.some((player) => playerIds.has(player.id)))) return null;
  if (!teams.length && allowDefault) return missing;
  return [...teams, ...missing.map(({ isDefault: _default, ...team }) => team)];
}
