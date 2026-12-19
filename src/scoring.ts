import type { GameState, Grade, MatchEvent, Skill, StatEvent, TeamSide } from './types';

// Indoor: sets 1-4 to 25, set 5 to 15, win by 2, best of 5
export function getSetLimit(setNumber: number): number {
  return setNumber >= 5 ? 15 : 25;
}

export function isSetWon(score: { own: number; opponent: number }, setNumber: number): boolean {
  const limit = getSetLimit(setNumber);
  const max = Math.max(score.own, score.opponent);
  const diff = Math.abs(score.own - score.opponent);
  return max >= limit && diff >= 2;
}

export const SETS_TO_WIN = 3;

// IDS-41 T01/RF02: match completion and set confirmation.
export function isMatchOver(sets: GameState['sets']): boolean {
  return sets.own >= SETS_TO_WIN || sets.opponent >= SETS_TO_WIN;
}

export function willFinishMatch(sets: GameState['sets'], winner: TeamSide): boolean {
  return sets[winner] + 1 >= SETS_TO_WIN;
}

export function getSetEndWinner(
  score: GameState['sets'],
  setNumber: number,
  matchOver: boolean,
): TeamSide | null {
  if (matchOver || !isSetWon(score, setNumber)) return null;
  return score.own > score.opponent ? 'own' : 'opponent';
}

// Preserve the confirmed set transition, including manual completion.
export function completeSet(
  state: GameState,
  winner: TeamSide,
  expected?: { matchId: string | null; set: number },
): GameState {
  const s = currentSetNumber(state);

  // IDS-146 RV-B03: reject stale or repeated set confirmations.
  if (isMatchOver(state.sets) || s > 5) return state;

  if (expected && (
    expected.matchId !== (state.matchId ?? null)
    || expected.set !== s
  )) return state;

  const sc = scoreForSet(state.events, s);
  const other: TeamSide = winner === 'own' ? 'opponent' : 'own';

  // Manual early completion remains possible, but never a tie
  // or a set awarded to the side that is not leading.
  if (sc[winner] <= sc[other]) return state;

  const sets = { ...state.sets, [winner]: state.sets[winner] + 1 };
  return {
    ...state,
    sets,
    setHistory: [...state.setHistory, sc],
    pending: null,
    templateLineup: state.lineups[s] ?? state.templateLineup,
  };
}

export function currentSetNumber(state: GameState): number {
  return state.setHistory.length + 1;
}

export function pointWinner(event: MatchEvent): TeamSide | null {
  // IDS-138: score-only corrections never determine service or court rotation.
  return event.kind === 'point' ? (event.manual ? null : event.team) : event.kind === 'stat' ? event.point : null;
}

export function applyScoreEvent(score: { own: number; opponent: number }, event: MatchEvent): void {
  const winner = pointWinner(event);
  if (winner) score[winner]++;
  if (event.kind === 'point' && event.manual) score[event.team]++;
  if (event.kind === 'scoreCorrection') score[event.team] = Math.max(0, score[event.team] - 1);
}

export function scoreForSet(events: MatchEvent[], set: number) {
  const score = { own: 0, opponent: 0 };
  for (const e of events) {
    if (e.set !== set) continue;
    applyScoreEvent(score, e);
  }
  return score;
}

// Which stats end the rally on their own
export function autoPointFor(skill: Skill, grade: Grade): TeamSide | null {
  if (skill === 'serve' && grade === 'plus') return 'own';      // ace
  if (skill === 'serve' && grade === 'minus') return 'opponent'; // serve error
  if (skill === 'attack' && grade === 'plus') return 'own';     // kill
  if (skill === 'attack' && grade === 'minus') return 'opponent'; // error / blocked
  return null;
}

// Team that won the last point in a set (they serve next)
export function lastPointWinner(events: MatchEvent[], set: number): TeamSide | null {
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i];
    if (e.set !== set) continue;
    const winner = pointWinner(e);
    if (winner) return winner;
  }
  return null;
}

// If we served the last rally and won it, the same player keeps serving
export function suggestedServer(events: MatchEvent[], set: number): string | null {
  let lastRallyId: string | undefined;
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i];
    if (e.set !== set) continue;
    if (pointWinner(e)) { lastRallyId = e.rallyId; break; }
  }
  if (!lastRallyId) return null;
  const rally = events.filter(e => e.rallyId === lastRallyId);
  const serve = rally.find((e): e is StatEvent => e.kind === 'stat' && e.skill === 'serve');
  const end = rally[rally.length - 1];
  const winner = pointWinner(end);
  return serve && winner === 'own' ? serve.playerId : null;
}
