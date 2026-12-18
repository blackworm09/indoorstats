import { courtState } from './court';
import { activePlayers, validateRoster, validRosterIdentities } from './roster';
import { GameState, Player } from './types';
import { currentSetNumber } from './scoring';
import { requiredReturnIds } from './substitutions';

export function hasMatch(state: GameState): boolean {
  return state.events.length > 0 || state.setHistory.length > 0 || state.sets.own > 0 || state.sets.opponent > 0
    || Object.keys(state.lineups).length > 0 || !!state.pending || !!state.lastRally
    || !!Object.keys(state.oppLineups ?? {}).length;
}

function courtReferences(state: GameState) {
  const set = currentSetNumber(state);
  const court = courtState(state, set);
  return [...court.positions, ...court.display, ...(court.liberoIds ?? []), ...court.liberoReplaces,
    ...requiredReturnIds(state, set)];
}

export function inactiveCourtReference(state: GameState): boolean {
  const active = state.activeRosterIds;
  return active !== undefined && courtReferences(state).some(id => !!id && !active.includes(id));
}

export function removalProblem(state: GameState, id: string): string | null {
  if (state.pending) return 'Finish the open rally before deselecting a player.';
  if (courtReferences(state).includes(id)) return 'This player is needed on court, as a libero or for a return substitution.';
  return null;
}

export function liberoChangeProblem(state: GameState, previous: Player, updated: Player): string | null {
  return (previous.role === 'libero') !== (updated.role === 'libero') && courtReferences(state).includes(previous.id)
    ? 'She is on court or set as libero. Change that first.' : null;
}

// IDS-82 AK82-05: a live correction updates future membership while preserving the historical registry.
export function correctRoster(state: GameState, selected: Player[]): GameState | null {
  const selectedIds = selected.map(p => p.id);
  if (!validRosterIdentities(selected) || !validateRoster(selected).valid) return null;
  if (activePlayers(state).some(p => !selectedIds.includes(p.id) && removalProblem(state, p.id))) return null;
  const incoming = new Map(selected.map(p => [p.id, p]));
  const known = new Set(state.players.map(p => p.id));
  for (const previous of state.players) {
    const updated = incoming.get(previous.id);
    // All references use the player ID, so name, number and role stay correctable after she has played.
    // Only a player needed on court cannot turn into a libero, or a libero in use into a court player.
    if (updated && liberoChangeProblem(state, previous, updated)) return null;
  }
  return {
    ...state,
    players: [...state.players.map(p => incoming.get(p.id) ?? p), ...selected.filter(p => !known.has(p.id))],
    activeRosterIds: selectedIds,
  };
}
