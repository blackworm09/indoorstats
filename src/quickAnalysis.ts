import { courtState } from './court';
import { oppCourt } from './opp';
import { pointCause } from './recentSetHistory';
import type { GameState, MatchEvent, TeamSide } from './types';
import { scoreForSet, setterPositions } from './utils';

type Tally = { won: number; total: number };
type Phase = 'so' | 'bp';
export type RotationPhase = Tally & { opponents: Map<number | null, Tally> };
export type QuickRotation = Tally & {
  rotation: number;
  so: RotationPhase;
  bp: RotationPhase;
  unknownPhase: number;
};

const tally = (): Tally => ({ won: 0, total: 0 });
const phaseTally = (): RotationPhase => ({ ...tally(), opponents: new Map() });
const count = (line: Tally, winner: TeamSide) => {
  line.total++;
  if (winner === 'own') line.won++;
};
const winnerOf = (event: MatchEvent) => event.kind === 'point' ? event.team : event.kind === 'stat' ? event.point : null;

const sources = ['Kills', 'Aces', 'Blocks', 'Attack errors', 'Service errors', 'Other faults', 'Cause unspecified'] as const;
const sourceOf = {
  attack: 'Kills', ace: 'Aces', block: 'Blocks', attackError: 'Attack errors',
  serveError: 'Service errors', opponentError: 'Other faults', ownError: 'Other faults',
} as const;

export function analysisSets(state: GameState) {
  const completed = state.setHistory.map((_, index) => index + 1);
  return [...new Set([1, ...completed, ...Object.keys(state.lineups ?? {}).map(Number), ...state.events.map(event => event.set)])]
    .sort((a, b) => a - b);
}

export function analysisScore(state: GameState, set: number | null) {
  if (set !== null) return state.setHistory[set - 1] ?? scoreForSet(state.events, set);
  return analysisSets(state).reduce((sum, number) => {
    const score = analysisScore(state, number);
    return { own: sum.own + score.own, opponent: sum.opponent + score.opponent };
  }, { own: 0, opponent: 0 });
}

// Why: Use pre-point replay for both teams. A missing first server can leave one
// team's positions uncertain after the first point, even when later phases are known.
// Refs: IDS-119
export function quickPoints(state: GameState, set: number | null) {
  const seen = new Set<string>();
  const events = state.events.filter(event => {
    if (set !== null && event.set !== set) return false;
    if (!winnerOf(event) || !event.rallyId) return true;
    const key = `${event.set}:${event.rallyId}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const replay = { ...state, events };
  const distribution = sources.map(label => ({ label, own: 0, opponent: 0 }));
  const phaseTotals = { so: tally(), bp: tally(), unknown: 0 };
  const previous = new Map<number, TeamSide>();
  const uncertain = new Map<number, TeamSide>();
  const rotations = new Map<number, QuickRotation>();
  const totals = { own: 0, opponent: 0 };
  let unknownRotation = 0;
  let unknownOpponent = 0;

  events.forEach((event, index) => {
    if (event.kind !== 'stat' && event.kind !== 'point') return;
    const winner = winnerOf(event);
    if (!winner) return;
    const cause = pointCause(event);
    distribution[sources.indexOf(cause ? sourceOf[cause] : 'Cause unspecified')][winner]++;
    totals[winner]++;

    const firstServe = state.lineups?.[event.set]?.firstServe ?? null;
    const serving = previous.get(event.set) ?? firstServe;
    const phase: Phase | null = serving === 'own' ? 'bp' : serving === 'opponent' ? 'so' : null;
    if (phase) count(phaseTotals[phase], winner);
    else phaseTotals.unknown++;

    const own = courtState(replay, event.set, index);
    const opponent = oppCourt(replay, event.set, index);
    const ownSetters = setterPositions(state, own.positions);
    const affectedTeam = uncertain.get(event.set);
    const ownRotation = ownSetters.length === 1 && affectedTeam !== 'own' ? ownSetters[0] : null;
    const opponentRotation = opponent.has && affectedTeam !== 'opponent'
      && opponent.roles.filter(role => role === 'S').length === 1 ? opponent.rotation : null;

    if (ownRotation === null) {
      unknownRotation++;
    } else {
      let row = rotations.get(ownRotation);
      if (!row) {
        row = { ...tally(), rotation: ownRotation, so: phaseTally(), bp: phaseTally(), unknownPhase: 0 };
        rotations.set(ownRotation, row);
      }
      count(row, winner);
      if (phase) {
        const line = row[phase];
        count(line, winner);
        const against = line.opponents.get(opponentRotation) ?? tally();
        count(against, winner);
        line.opponents.set(opponentRotation, against);
        if (opponentRotation === null) unknownOpponent++;
      } else {
        row.unknownPhase++;
      }
    }

    if (!serving) uncertain.set(event.set, winner);
    previous.set(event.set, winner);
  });

  const score = analysisScore(state, set);
  const scoreMatches = score.own === totals.own && score.opponent === totals.opponent;
  return { distribution, phaseTotals, rotations: [...rotations.values()], unknownRotation, unknownOpponent, totals, scoreMatches };
}

export function rotationExtremes(rows: QuickRotation[]) {
  const compare = (a: QuickRotation, b: QuickRotation) => b.won * a.total - a.won * b.total;
  const ranked = rows.filter(row => row.total > 0).sort((a, b) => compare(a, b) || a.rotation - b.rotation);
  const tied = new Set(ranked.filter((row, index) =>
    (index > 0 && compare(row, ranked[index - 1]) === 0)
    || (index + 1 < ranked.length && compare(row, ranked[index + 1]) === 0)).map(row => row.rotation));
  if (ranked.length < 2 || compare(ranked[0], ranked[ranked.length - 1]) === 0) {
    return { strongest: [], weakest: [], observations: ranked, tied };
  }
  const size = ranked.length >= 4 ? 2 : 1;
  const strongest = ranked.slice(0, size);
  const weakest = ranked.slice(-size).sort((a, b) => compare(b, a) || a.rotation - b.rotation);
  return { strongest, weakest, observations: [], tied };
}
