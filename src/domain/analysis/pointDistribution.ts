import { pointCause } from './recentSetHistory';
import type { GameState } from '../../contracts/match';
import type { MatchEvent } from '../../contracts/events';
import type { TeamSide } from '../../contracts/lineup';
import { pointWinner, scoreForSet } from '../match/scoring';

type TerminalEvent = Extract<MatchEvent, { kind: 'point' | 'stat' }>;
type Cause = NonNullable<ReturnType<typeof pointCause>>;
type Point = { index: number; winner: TeamSide; cause?: Cause };

export { pointWinner } from '../match/scoring';

function terminalCause(event: TerminalEvent, winner: TeamSide): Cause | undefined {
  const cause = pointCause(event);
  if (event.kind === 'point') {
    if (event.reason === 'other') return cause;
    const expected =
      event.reason === 'opp_blocked' || event.reason === 'opp_serve_error' || event.reason === 'opp_attack_error'
        ? 'own'
        : 'opponent';
    return winner === expected ? cause : undefined;
  }
  if (winner === 'own') {
    if (cause === 'ace' || cause === 'attack') return cause;
    // The old positive attack grade unambiguously meant a kill when it also awarded the point.
    if (event.skill === 'attack' && event.code === undefined && event.grade === 'plus') return 'attack';
  } else if (cause === 'block' || cause === 'serveError' || cause === 'attackError') {
    return cause;
  }
}

export function terminalPoints(events: readonly MatchEvent[], set: number | null) {
  const points = new Map<number, Point>();
  const rallies = new Map<string, { first: Point; differentWinner: boolean; causes: Set<Cause> }>();
  events.forEach((event, index) => {
    if ((set !== null && event.set !== set) || (event.kind !== 'point' && event.kind !== 'stat')) return;
    const winner = pointWinner(event);
    if (!winner) return;
    const cause = terminalCause(event, winner);
    const point = { index, winner, cause };
    if (!event.rallyId) {
      points.set(index, point);
      return;
    }
    const key = `${event.set}:${event.rallyId}`;
    const rally = rallies.get(key);
    if (!rally) {
      rallies.set(key, { first: point, differentWinner: false, causes: new Set(cause ? [cause] : []) });
    } else {
      if (winner !== rally.first.winner) rally.differentWinner = true;
      if (cause) rally.causes.add(cause);
    }
  });
  let conflicts = 0;
  const winnerConflicts = new Set<number>();
  for (const { first, differentWinner, causes } of rallies.values()) {
    if (differentWinner || causes.size > 1) conflicts++;
    // A conflicting winner cannot award a point. Conflicting causes retain the known winner.
    if (differentWinner) winnerConflicts.add(first.index);
    else points.set(first.index, { ...first, cause: causes.size === 1 ? [...causes][0] : undefined });
  }
  return { points, conflicts, winnerConflicts };
}

const categories = ['Kills', 'Aces', 'Blocks', 'Attack errors', 'Service errors', 'Other faults'] as const;
const categoryOf: Record<Cause, (typeof categories)[number]> = {
  attack: 'Kills',
  ace: 'Aces',
  block: 'Blocks',
  attackError: 'Attack errors',
  serveError: 'Service errors',
  opponentError: 'Other faults',
  ownError: 'Other faults',
};

// IDS-119 RV-B02: both reports use the same terminal points and compare with the existing score.
export function pointDistribution(state: GameState, set: number | null) {
  const { points, conflicts } = terminalPoints(state.events, set);
  const counts = new Map(categories.map((label) => [label, { own: 0, opponent: 0 }]));
  const unknown = { own: 0, opponent: 0 };
  const totals = { own: 0, opponent: 0 };
  for (const { cause, winner } of points.values()) {
    (cause ? counts.get(categoryOf[cause])! : unknown)[winner]++;
    totals[winner]++;
  }
  const sets =
    set === null
      ? new Set([...state.setHistory.map((_, index) => index + 1), ...state.events.map((event) => event.set)])
      : [set];
  const score = { own: 0, opponent: 0 };
  for (const number of sets) {
    const value = state.setHistory[number - 1] ?? scoreForSet(state.events, number);
    score.own += value.own;
    score.opponent += value.opponent;
  }
  const corrections = { own: 0, opponent: 0 };
  for (const event of state.events) {
    if (set !== null && event.set !== set) continue;
    if (event.kind === 'point' && event.manual) corrections[event.team]++;
    if (event.kind === 'scoreCorrection') corrections[event.team]--;
  }
  return {
    rows: Array.from(counts, ([label, { own, opponent }]): [string, number, number] => [label, own, opponent]),
    totals,
    unknown,
    conflicts,
    scoreMatches:
      totals.own + corrections.own === score.own && totals.opponent + corrections.opponent === score.opponent,
  };
}
