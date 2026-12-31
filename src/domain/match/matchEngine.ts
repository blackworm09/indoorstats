import { appendWithLiberoRest, type courtState } from '../lineup/court';
import { inactiveCourtReference } from '../roster/matchRoster';
import { appendOpponentWithLiberoRest, oppCourt, rewindOpponentCapture } from '../lineup/opponentCourt';
import { currentSetHasPlay, withOpponentStart } from './setup';
import { isRotation, lightRotationTrack, oppositeRotation } from '../lineup/opponentRotation';
import { validOpponentRosterEvent } from '../roster/opponentRoster';
import { completeSet, currentSetNumber, getSetEndWinner, matchFinished, scoreForSet } from './scoring';
import { legalSubsIn } from '../lineup/substitutions';
import { TIMEOUTS_PER_SET } from '../../contracts/events';
import type { GameState } from '../../contracts/match';
import type { LiberoEvent, MatchEvent, PendingRally, TimeoutEvent } from '../../contracts/events';
import type { Player, TeamSide } from '../../contracts/lineup';

// Refs: IDS-156. Preserve the existing match and history transitions.
type HistoryFailure = 'opponent-capture' | 'inactive-player';
type HistoryResult = GameState | HistoryFailure;

const SIDE_KINDS: MatchEvent['kind'][] = [
  'sub',
  'libero',
  'rotate',
  'timeout',
  'oppSub',
  'oppRotate',
  'oppLibero',
  'oppLight',
];

function lastEventIndex(events: readonly MatchEvent[], set: number): number {
  for (let i = events.length - 1; i >= 0; i--) {
    if (events[i].set === set) return i;
  }
  return -1;
}

function rallyToReopen(state: GameState, set: number) {
  const last = state.lastRally;
  if (!last || last.set !== set) return null;
  return state.events[lastEventIndex(state.events, set)]?.rallyId === last.rallyId ? last : null;
}

export function canBack(state: GameState): boolean {
  const set = currentSetNumber(state);
  return (state.pending?.set === set && state.pending.history.length > 0) || !!rallyToReopen(state, set);
}

// Back restores one step, or reopens the last point at its final rating.
export function back(state: GameState, roster: readonly Player[]): HistoryResult {
  const snapshot = state.lastRally?.pending;
  if (!state.pending && snapshot?.actions.some((e) => e.kind === 'stat' && !roster.some((p) => p.id === e.playerId))) {
    return 'inactive-player';
  }
  const set = currentSetNumber(state);
  const pending = state.pending?.set === set ? state.pending : null;
  if (pending && pending.history.length > 0) {
    const entry = pending.history[pending.history.length - 1];
    return {
      ...state,
      pending: {
        ...pending,
        step: entry.step,
        actions: pending.actions.slice(0, entry.actionCount),
        trail: (pending.trail ?? []).slice(0, entry.trailCount ?? 0),
        history: pending.history.slice(0, -1),
      },
    };
  }
  const last = rallyToReopen(state, set);
  if (!last) return state;
  const candidate = {
    ...state,
    events: state.events.filter((e) => e.rallyId !== last.rallyId),
    pending: last.pending,
    lastRally: null,
  };
  return rewindOpponentCapture(state, candidate) ?? 'opponent-capture';
}

export function canUndo(state: GameState): boolean {
  const set = currentSetNumber(state);
  return lastEventIndex(state.events, set) >= 0 || state.pending?.set === set || !!state.lineups?.[set]?.firstServe;
}

function undoCandidate(state: GameState): GameState {
  const set = currentSetNumber(state);
  const lastIndex = lastEventIndex(state.events, set);
  const last = state.events[lastIndex];
  const pending = state.pending;
  // A side event at or after the first action goes first. Later Pending actions
  // and events in other sets do not affect that ordering.
  if (pending && pending.set === set && pending.actions.length > 0) {
    const sideAfter = last && SIDE_KINDS.includes(last.kind) && last.timestamp >= pending.actions[0].timestamp;
    if (!sideAfter) return { ...state, pending: null };
  }
  if (lastIndex < 0) {
    if (pending) return { ...state, pending: null };
    const lineup = state.lineups?.[set];
    return lineup?.firstServe
      ? { ...state, lineups: { ...state.lineups, [set]: { ...lineup, firstServe: null } } }
      : state;
  }
  const events = last.rallyId
    ? state.events.filter((e) => e.rallyId !== last.rallyId)
    : state.events.filter((_, i) => i !== lastIndex);
  const side = SIDE_KINDS.includes(last.kind);
  return { ...state, events, pending: side ? pending : null, lastRally: side ? state.lastRally : null };
}

export function undo(state: GameState): HistoryResult {
  const candidate = undoCandidate(state);
  if (candidate === state) return state;
  const next = rewindOpponentCapture(state, candidate);
  if (!next) return 'opponent-capture';
  if (inactiveCourtReference(next)) return 'inactive-player';
  return next;
}

export function redoCandidate(stack: readonly GameState[]): GameState | undefined {
  return stack[stack.length - 1];
}

export function appendMatchEvent(state: GameState, event: MatchEvent): GameState {
  return { ...state, events: [...state.events, event] };
}

/** Libero change from now on. Returns null for a setup that could not be played, or during a rally. */
export function changeLibero(
  state: GameState,
  set: number,
  roster: readonly Player[],
  court: Pick<ReturnType<typeof courtState>, 'positions'>,
  next: Pick<LiberoEvent, 'liberoId' | 'libero2Id' | 'replaces'>,
  event: { id: string; timestamp: number },
): GameState | null {
  if (state.pending?.set === set && (state.pending.actions.length > 0 || state.pending.history.length > 0)) return null;
  const isLibero = (id: string) => roster.some((p) => p.id === id && p.role === 'libero');
  const { liberoId, libero2Id } = next;
  if (liberoId ? !isLibero(liberoId) : libero2Id) return null;
  if (libero2Id && (!isLibero(libero2Id) || libero2Id === liberoId)) return null;
  const replaces = liberoId ? [...new Set(next.replaces)] : [];
  if (liberoId && (replaces.length < 1 || replaces.length > 2 || replaces.some((id) => !court.positions.includes(id))))
    return null;
  return appendWithLiberoRest(state, { kind: 'libero', ...event, set, liberoId, libero2Id, replaces });
}

export function applyOpponentEvent(state: GameState, event: MatchEvent): GameState {
  if (state.oppRoster?.length && !validOpponentRosterEvent(oppCourt(state, event.set), state.oppRoster, event))
    return state;
  // Legacy number corrections also resolve unknown attacks for that slot in this set.
  const events =
    event.kind === 'oppSub' && event.fix
      ? state.events.map((e) =>
          e.kind === 'oppAttack' && e.set === event.set && e.slot === event.slot && e.num === '?'
            ? { ...e, num: event.num }
            : e,
        )
      : state.events;
  if (event.kind === 'oppSub' || event.kind === 'oppLibero')
    return appendOpponentWithLiberoRest({ ...state, events }, event);
  return { ...state, events: [...events, event] };
}

// IDS-161: before the first rally this is the starting rotation. Later it only counts from now on.
export function observeOpponentRotation(
  state: GameState,
  set: number,
  rotation: number | null,
  event: { id: string; timestamp: number },
): GameState {
  if (rotation !== null && !isRotation(rotation)) return state;
  if (!currentSetHasPlay(state)) return withOpponentStart(state, set, rotation);
  const { current } = lightRotationTrack(state, set);
  if (current.rotation === rotation) return state;
  return appendMatchEvent(state, { kind: 'oppLight', ...event, set, rotation, double: current.double });
}

// On and off are the same step: their setter moves to the opposite position.
export function toggleOpponentDoubleSwitch(
  state: GameState,
  set: number,
  event: { id: string; timestamp: number },
): GameState {
  const { current } = lightRotationTrack(state, set);
  if (current.rotation === null || !currentSetHasPlay(state)) return state;
  return appendMatchEvent(state, {
    kind: 'oppLight',
    ...event,
    set,
    rotation: oppositeRotation(current.rotation),
    double: !current.double,
  });
}

export function countTimeouts(events: readonly MatchEvent[], set: number, team: TeamSide): number {
  return events.filter((e) => e.set === set && e.kind === 'timeout' && e.team === team).length;
}

export function applyTimeout(state: GameState, event: TimeoutEvent): GameState {
  if (
    currentSetNumber(state) !== event.set ||
    matchFinished(state) ||
    countTimeouts(state.events, event.set, event.team) >= TIMEOUTS_PER_SET
  )
    return state;
  return appendMatchEvent(state, event);
}

export function substitution(
  state: GameState,
  set: number,
  roster: readonly Player[],
  court: Pick<ReturnType<typeof courtState>, 'positions' | 'display'>,
  inId: string,
  outId: string,
) {
  const inPlayer = roster.find((p) => p.id === inId);
  const outPlayer = roster.find((p) => p.id === outId);
  if (!inPlayer || !outPlayer || inId === outId) return null;
  const counts = inPlayer.role !== 'libero' && outPlayer.role !== 'libero';
  if (state.activeRosterIds !== undefined) {
    // The player under the libero can be substituted too: she comes back and leaves in the same interruption.
    if (!court.display.includes(outId) && !(counts && court.positions.includes(outId))) return null;
    if (counts && !legalSubsIn(state, set, outId, court.positions).includes(inId)) return null;
    if (!counts && (inPlayer.role !== 'libero' || outPlayer.role !== 'libero')) return null;
  }
  return { inPlayer, outPlayer, counts };
}

export function commitRally(
  state: GameState,
  events: readonly MatchEvent[],
  rallyId: string | undefined,
  snapshot?: PendingRally,
): GameState {
  return {
    ...state,
    events: [...state.events, ...events],
    pending: null,
    lastRally: snapshot && rallyId ? { set: currentSetNumber(state), rallyId, pending: snapshot } : null,
  };
}

export function correctScore(
  state: GameState,
  team: TeamSide,
  delta: 1 | -1,
  event: { id: string; timestamp: number },
): GameState {
  const set = currentSetNumber(state);
  if (matchFinished(state) || !state.lineups[set]?.firstServe) return state;
  const score = scoreForSet(state.events, set);
  if (delta === -1 && score[team] === 0) return state;
  if (getSetEndWinner(score, set, false)) return state;
  // IDS-138: both corrections adjust only the score and discard the unfinished draft.
  if (delta === 1) return commitRally(state, [{ kind: 'point', ...event, set, team, manual: true }], undefined);
  return {
    ...state,
    events: [...state.events, { kind: 'scoreCorrection', ...event, set, team }],
    pending: null,
    lastRally: null,
  };
}

export function updatePending(state: GameState, pending: PendingRally | null): GameState {
  return { ...state, pending };
}

export function chooseFirstServe(state: GameState, set: number, team: TeamSide): GameState {
  const lineup = state.lineups?.[set];
  return lineup ? { ...state, lineups: { ...state.lineups, [set]: { ...lineup, firstServe: team } } } : state;
}

export function finishSet(
  state: GameState,
  winner: TeamSide,
  expected: { matchId: string | null; set: number },
  score: GameState['sets'],
): GameState {
  if (getSetEndWinner(score, expected.set, matchFinished(state)) !== winner) return state;
  return completeSet(state, winner, expected);
}

// IDS-165: restore the last tap, not a whole rally. Never discard grouped legacy
// events if there is no draft from which to reconstruct the preceding actions.
export function reopenPoint(state: GameState, roster: readonly Player[]): HistoryResult {
  const set = currentSetNumber(state);
  if (matchFinished(state) || state.pending) return state;
  const last = state.events[lastEventIndex(state.events, set)];
  if (!last) return state;
  if (rallyToReopen(state, set)) return back(state, roster);
  if (last.rallyId && state.events.some((e) => e !== last && e.rallyId === last.rallyId)) return state;
  if (last.kind !== 'point' && last.kind !== 'scoreCorrection' && !(last.kind === 'stat' && last.point)) return state;
  return undo(state);
}

// Only the break before the next set can return to the previous result.
export function reopenSet(state: GameState): GameState | 'inactive-player' {
  const last = state.setHistory.at(-1);
  if (!last || matchFinished(state) || currentSetHasPlay(state)) return state;
  const winner: TeamSide = last.own > last.opponent ? 'own' : 'opponent';
  const next = {
    ...state,
    setHistory: state.setHistory.slice(0, -1),
    sets: { ...state.sets, [winner]: Math.max(0, state.sets[winner] - 1) },
  };
  return inactiveCourtReference(next) ? 'inactive-player' : next;
}
