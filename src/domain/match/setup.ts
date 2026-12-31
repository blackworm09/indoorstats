import type { GameState } from '../../contracts/match';
import type { SetLineup, OppLineup } from '../../contracts/lineup';
import { activePlayers, validLineup } from '../roster/roster';
import { validOpponentLineup, validOpponentRoster } from '../roster/opponentRoster';
import { validPreparedMatch } from './preparedMatch';
import { currentSetNumber, matchFinished } from './scoring';
import { defaultLineup } from '../lineup/court';
import { isRotation } from '../lineup/opponentRotation';

// IDS-146: the new prepared-match flow must never overwrite a played set, pending rally,
// or the first-serve decision of a match already entered through the live screen.
export function canEditPreparation(state: GameState): boolean {
  return (
    !!state.matchId &&
    !state.events.length &&
    !state.setHistory.length &&
    state.sets.own === 0 &&
    state.sets.opponent === 0 &&
    !state.pending &&
    !state.lastRally &&
    !state.lineups[1]?.firstServe &&
    Object.keys(state.lineups).every((key) => key === '1') &&
    Object.keys(state.oppLineups ?? {}).every((key) => key === '1')
  );
}

const ownReady = (state: GameState) => !!state.lineups[1] && validLineup(state.lineups[1], activePlayers(state));

export function initialPreparationStep(state: GameState): 'own' | 'opponent' | null {
  if (!canEditSetPreparation(state)) return null;
  if (!setOwnReady(state)) return 'own';
  return setOpponentReady(state) ? null : 'opponent';
}

// Back within the original setup can re-confirm rosters of the same unplayed match.
// A confirmed own lineup remains valid only for the same team and eligible players.
// Never treat an unsaved editor draft as a confirmed lineup or change the match ID.
export function reconfirmPreparation(current: GameState, draft: GameState): GameState | null {
  if (
    !canEditPreparation(current) ||
    current.matchId !== draft.matchId ||
    !validPreparedMatch(draft) ||
    Object.keys(current.oppLineups ?? {}).length
  )
    return null;
  const own = current.lineups[1];
  const keep = current.teamId === draft.teamId && own && validLineup(own, activePlayers(draft));
  return {
    ...draft,
    ...(keep ? { lineups: { 1: own }, templateLineup: own } : {}),
    ...(current.oppStartRotations && !draft.oppScout ? { oppStartRotations: current.oppStartRotations } : {}),
  };
}

export function confirmOwnPreparation(
  state: GameState,
  id: string,
  lineup: SetLineup,
  scout: boolean,
): GameState | null {
  if (
    state.matchId !== id ||
    !canEditPreparation(state) ||
    !!state.oppScout !== scout ||
    !validLineup(lineup, activePlayers(state)) ||
    lineup.firstServe !== null ||
    (scout && !validOpponentRoster(state.oppRoster ?? [])) ||
    Object.keys(state.oppLineups ?? {}).length
  )
    return null;
  return { ...state, lineups: { 1: lineup }, templateLineup: lineup };
}

export function confirmOpponentPreparation(state: GameState, id: string, lineup: OppLineup): GameState | null {
  const roster = state.oppRoster ?? [];
  if (
    state.matchId !== id ||
    !canEditPreparation(state) ||
    !state.oppScout ||
    !ownReady(state) ||
    !validOpponentRoster(roster) ||
    !validOpponentLineup(lineup, roster) ||
    Object.keys(state.oppLineups ?? {}).length
  )
    return null;
  return { ...state, oppLineups: { 1: { ...lineup, capture: { kind: 'start' } } } };
}

// IDS-136: use the existing event/capture boundary. An empty rally contains no recorded action.
export function currentSetHasPlay(state: GameState): boolean {
  const set = currentSetNumber(state);
  return (
    state.events.some((event) => event.set === set) ||
    (state.pending?.set === set && (state.pending.actions.length > 0 || state.pending.history.length > 0)) ||
    state.lastRally?.set === set
  );
}

export function canEditSetPreparation(state: GameState): boolean {
  const set = currentSetNumber(state);
  return (
    !!state.matchId &&
    set <= 5 &&
    !matchFinished(state) &&
    (!state.oppScout || state.oppRoster?.length !== 0) &&
    !currentSetHasPlay(state)
  );
}

export function setOwnReady(state: GameState): boolean {
  const lineup = state.lineups[currentSetNumber(state)];
  return !!lineup && validLineup(lineup, activePlayers(state));
}

function validSetOpponent(state: GameState, lineup: OppLineup): boolean {
  const roster = state.oppRoster;
  if (roster !== undefined) return validOpponentRoster(roster) && validOpponentLineup(lineup, roster);
  // Older manual-opponent matches use number-based input without a roster.
  return (
    lineup.nums.length === 6 &&
    lineup.nums.every(Boolean) &&
    lineup.roles.length === 6 &&
    (lineup.libero.mode === 'none' ||
      (!!lineup.libero.rec &&
        (lineup.libero.mode !== 'two' || (!!lineup.libero.def && lineup.libero.rec !== lineup.libero.def)) &&
        lineup.libero.replaces.length > 0))
  );
}

export function setOpponentReady(state: GameState): boolean {
  const lineup = state.oppLineups?.[currentSetNumber(state)];
  return !state.oppScout || (!!lineup && validSetOpponent(state, lineup));
}

export function confirmSetOwnPreparation(state: GameState, id: string, lineup: SetLineup): GameState | null {
  if (state.matchId !== id || !canEditSetPreparation(state) || !validLineup(lineup, activePlayers(state))) return null;
  const set = currentSetNumber(state);
  const firstServe = (state.lineups[set] ?? defaultLineup(state, set)).firstServe;
  const confirmed = { ...lineup, firstServe };
  return { ...state, lineups: { ...state.lineups, [set]: confirmed }, templateLineup: confirmed, pending: null };
}

export function confirmSetOpponentPreparation(state: GameState, id: string, lineup: OppLineup): GameState | null {
  if (state.matchId !== id || !state.oppScout || !canEditSetPreparation(state) || !validSetOpponent(state, lineup))
    return null;
  const set = currentSetNumber(state);
  return { ...state, oppLineups: { ...state.oppLineups, [set]: { ...lineup, capture: { kind: 'start' } } } };
}

// IDS-161: optional starting rotation of an opponent without individual scouting. null = unknown.
export function withOpponentStart(state: GameState, set: number, rotation: number | null): GameState {
  const { [set]: _previous, ...others } = state.oppStartRotations ?? {};
  return { ...state, oppStartRotations: rotation === null ? others : { ...others, [set]: rotation } };
}

export function confirmOpponentStart(state: GameState, id: string, rotation: number | null): GameState | null {
  if (
    state.matchId !== id ||
    state.oppScout ||
    !canEditSetPreparation(state) ||
    (rotation !== null && !isRotation(rotation))
  )
    return null;
  return withOpponentStart(state, currentSetNumber(state), rotation);
}

// IDS-146 RV-B04: an enabled opponent scout requires a confirmed
// opponent lineup for each new, unplayed subsequent set.
// Never retroactively impose preparation on an already played set.
export function requiresOpponentPreparation(state: GameState): boolean {
  const set = currentSetNumber(state);

  return (
    set >= 2 &&
    set <= 5 &&
    !matchFinished(state) &&
    state.oppScout === true &&
    !state.oppLineups?.[set] &&
    !state.events.some((event) => event.set === set) &&
    state.pending?.set !== set &&
    state.lastRally?.set !== set
  );
}
