import type { GameState, SetLineup, OppLineup } from './types';
import { activePlayers, validLineup } from './roster';
import { validOpponentLineup, validOpponentRoster } from './opponentRoster';
import { validPreparedMatch } from './preparedMatch';
import { currentSetNumber, isMatchOver } from './scoring';

// IDS-146: the new prepared-match flow must never overwrite a played set, pending rally,
// or the first-serve decision of a match already entered through the live screen.
export function canEditPreparation(state: GameState): boolean {
  return !!state.matchId && !state.events.length && !state.setHistory.length
    && state.sets.own === 0 && state.sets.opponent === 0 && !state.pending && !state.lastRally
    && !state.lineups[1]?.firstServe && Object.keys(state.lineups).every(key => key === '1')
    && Object.keys(state.oppLineups ?? {}).every(key => key === '1');
}

const ownReady = (state: GameState) => !!state.lineups[1] && validLineup(state.lineups[1], activePlayers(state));
const opponentReady = (state: GameState) => !state.oppScout || (!!state.oppLineups?.[1]
  && validOpponentRoster(state.oppRoster ?? []) && validOpponentLineup(state.oppLineups[1], state.oppRoster ?? []));

export function initialPreparationStep(state: GameState): 'own' | 'opponent' | null {
  if (!canEditPreparation(state)) return null;
  if (!ownReady(state)) return 'own';
  return opponentReady(state) ? null : 'opponent';
}

// Back within the original setup can re-confirm rosters of the same unplayed match.
// A confirmed own lineup remains valid only for the same team and eligible players.
// Never treat an unsaved editor draft as a confirmed lineup or change the match ID.
export function reconfirmPreparation(current: GameState, draft: GameState): GameState | null {
  if (!canEditPreparation(current) || current.matchId !== draft.matchId || !validPreparedMatch(draft)
    || Object.keys(current.oppLineups ?? {}).length) return null;
  const own = current.lineups[1];
  const keep = current.teamId === draft.teamId && own && validLineup(own, activePlayers(draft));
  return { ...draft, ...(keep ? { lineups: { 1: own }, templateLineup: own } : {}) };
}

export function confirmOwnPreparation(state: GameState, id: string, lineup: SetLineup, scout: boolean): GameState | null {
  if (state.matchId !== id || !canEditPreparation(state) || !!state.oppScout !== scout
    || !validLineup(lineup, activePlayers(state)) || lineup.firstServe !== null
    || (scout && !validOpponentRoster(state.oppRoster ?? [])) || Object.keys(state.oppLineups ?? {}).length) return null;
  return { ...state, lineups: { 1: lineup }, templateLineup: lineup };
}

export function confirmOpponentPreparation(state: GameState, id: string, lineup: OppLineup): GameState | null {
  const roster = state.oppRoster ?? [];
  if (state.matchId !== id || !canEditPreparation(state) || !state.oppScout || !ownReady(state)
    || !validOpponentRoster(roster) || !validOpponentLineup(lineup, roster)
    || Object.keys(state.oppLineups ?? {}).length) return null;
  return { ...state, oppLineups: { 1: { ...lineup, capture: { kind: 'start' } } } };
}

// IDS-146 RV-B04: an enabled opponent scout requires a confirmed
// opponent lineup for each new, unplayed subsequent set.
// Never retroactively impose preparation on an already played set.
export function requiresOpponentPreparation(state: GameState): boolean {
  const set = currentSetNumber(state);

  return set >= 2 && set <= 5
    && !isMatchOver(state.sets)
    && state.oppScout === true
    && !state.oppLineups?.[set]
    && !state.events.some(event => event.set === set)
    && state.pending?.set !== set
    && state.lastRally?.set !== set;
}
