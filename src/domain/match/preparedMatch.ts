import type { GameState } from '../../contracts/match';
import { hasMatchShape } from './matchShape';
import { validOpponentRoster } from '../roster/opponentRoster';
import { validateRoster, validRosterIdentities } from '../roster/roster';
import { validMatchDate } from './matchDate';

function hasEmptyMatchScore(state: GameState) {
  return (
    Array.isArray(state.events) &&
    !state.events.length &&
    Array.isArray(state.setHistory) &&
    !state.setHistory.length &&
    !!state.sets &&
    state.sets.own === 0 &&
    state.sets.opponent === 0
  );
}

function hasNoPreparedLineup(state: GameState) {
  return (
    state.pending === null &&
    !state.lastRally &&
    !!state.lineups &&
    !Object.keys(state.lineups).length &&
    !Object.keys(state.oppLineups ?? {}).length &&
    !state.templateLineup
  );
}

export function validPreparedMatch(state: GameState): boolean {
  if (
    !hasMatchShape(state) ||
    !state.matchId ||
    !state.teamId?.trim() ||
    !state.opponentName?.trim() ||
    !validMatchDate(state.matchDate) ||
    !hasEmptyMatchScore(state) ||
    !hasNoPreparedLineup(state)
  )
    return false;
  if (
    state.activeRosterIds !== undefined &&
    (state.activeRosterIds.length !== state.players.length ||
      new Set(state.activeRosterIds).size !== state.players.length ||
      state.players.some((player) => !state.activeRosterIds!.includes(player.id)))
  )
    return false;
  return (
    validateRoster(state.players).valid &&
    validRosterIdentities(state.players) &&
    state.players.filter((player) => player.role !== 'libero').length >= 6 &&
    (state.oppScout ? validOpponentRoster(state.oppRoster ?? []) : !state.oppRoster?.length)
  );
}
