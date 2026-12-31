import { courtState } from './court';
import { currentSetNumber } from '../match/scoring';
import type { GameState } from '../../contracts/match';

// The setter on court gets the credit for a teammate's attack. No credit when she attacks herself.
export function setterFor(state: GameState, attackerId: string): string | null {
  const court = courtState(state, currentSetNumber(state));
  const setters = setterPositions(state, court.positions);
  const setterId = setters.length === 1 ? court.positions[setters[0] - 1] : null;
  if (!setterId || setterId === attackerId) return null;
  return setterId;
}

export function setterPositions(state: GameState, positions: (string | null)[]): number[] {
  const setters = new Set(state.players.filter((player) => player.role === 'setter').map((player) => player.id));
  return positions.flatMap((id, index) => (id && setters.has(id) ? [index + 1] : []));
}
