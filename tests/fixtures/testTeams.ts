import { createTestTeams } from '../../src/infrastructure/persistence/testTeams';
import type { Player } from '../../src/contracts/lineup';

export function negativeTestRosters(): Record<string, Player[]> {
  const players = createTestTeams()[0].players;
  return {
    'canonical duplicate (1/01)': players.map((player, index) => (index === 1 ? { ...player, number: '01' } : player)),
    'missing number': players.map((player, index) => (index === 0 ? { ...player, number: '' } : player)),
    'fewer than six field players': players.filter((player) => player.role === 'libero').concat(players.slice(0, 5)),
  };
}
