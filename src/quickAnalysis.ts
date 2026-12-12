import { courtState } from './court';
import { oppCourt, opponentCaptureBoundary } from './opp';
import { pointWinner, terminalPoints } from './pointDistribution';
import type { GameState, TeamSide } from './types';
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

// Why: In Quick, opponent positions are known only after a verified capture.
// A later capture resolves earlier rotation uncertainty for subsequent rallies.
// Refs: IDS-119
export function quickPoints(state: GameState, set: number | null) {
  const { points } = terminalPoints(state.events, set);
  const events = state.events.filter((event, index) => (set === null || event.set === set)
    && (!pointWinner(event) || points.has(index)));
  const replay = { ...state, events };
  const phaseTotals = { so: tally(), bp: tally(), unknown: 0 };
  const previous = new Map<number, TeamSide>();
  const uncertain = new Map<number, { team: TeamSide; index: number }>();
  const boundaries = new Map(analysisSets(state).map(number => [
    number, opponentCaptureBoundary(events, number, state.oppLineups?.[number]?.capture),
  ]));
  const rotations = new Map<number, QuickRotation>();
  let unknownRotation = 0;
  let unknownOpponent = 0;

  events.forEach((event, index) => {
    if (event.kind !== 'stat' && event.kind !== 'point') return;
    const winner = pointWinner(event);
    if (!winner) return;

    const firstServe = state.lineups?.[event.set]?.firstServe ?? null;
    const serving = previous.get(event.set) ?? firstServe;
    const phase: Phase | null = serving === 'own' ? 'bp' : serving === 'opponent' ? 'so' : null;
    if (phase) count(phaseTotals[phase], winner);
    else phaseTotals.unknown++;

    const own = courtState(replay, event.set, index);
    const opponent = oppCourt(replay, event.set, index);
    const ownSetters = setterPositions(state, own.positions);
    const uncertainRotation = uncertain.get(event.set);
    const ownRotation = ownSetters.length === 1 && uncertainRotation?.team !== 'own' ? ownSetters[0] : null;
    const boundary = boundaries.get(event.set) ?? 0;
    const captured = !!state.oppLineups?.[event.set]?.capture && index >= boundary;
    const opponentUncertain = uncertainRotation?.team === 'opponent' && uncertainRotation.index >= boundary;
    const opponentRotation = captured && opponent.has && !opponentUncertain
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

    if (!serving) uncertain.set(event.set, { team: winner, index });
    previous.set(event.set, winner);
  });

  return { phaseTotals, rotations: [...rotations.values()], unknownRotation, unknownOpponent };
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
