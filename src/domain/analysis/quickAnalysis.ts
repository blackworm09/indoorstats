import { courtState } from '../lineup/court';
import { oppCourt, opponentCaptureBoundary } from '../lineup/opponentCourt';
import { pointWinner, terminalPoints } from './pointDistribution';
import type { GameState } from '../../contracts/match';
import type { TeamSide } from '../../contracts/lineup';
import { scoreForSet } from '../match/scoring';
import { setterPositions } from '../lineup/setterLineup';
import { lightRotationTrack } from '../lineup/opponentRotation';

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
  return [
    ...new Set([
      1,
      ...completed,
      ...Object.keys(state.lineups ?? {}).map(Number),
      ...state.events.map((event) => event.set),
    ]),
  ].sort((a, b) => a - b);
}

export function analysisScore(state: GameState, set: number | null) {
  if (set !== null) return state.setHistory[set - 1] ?? scoreForSet(state.events, set);
  return analysisSets(state).reduce(
    (sum, number) => {
      const score = analysisScore(state, number);
      return { own: sum.own + score.own, opponent: sum.opponent + score.opponent };
    },
    { own: 0, opponent: 0 },
  );
}

// Why: In Quick, opponent positions are known only after a verified capture.
// A later capture resolves earlier opponent rotation uncertainty for subsequent rallies.
// Refs: IDS-119 RV-B01a/b
export function quickPoints(state: GameState, set: number | null) {
  const { points, winnerConflicts } = terminalPoints(state.events, set);
  const replayIndices = new Map<number, number>();
  const events = state.events.filter((event, index) => {
    if ((set !== null && event.set !== set) || (pointWinner(event) && !points.has(index))) return false;
    replayIndices.set(index, replayIndices.size);
    return true;
  });
  const replay = { ...state, events };
  const phaseTotals = { so: tally(), bp: tally(), unknown: 0 };
  const previous = new Map<number, TeamSide | null>();
  const uncertain = new Map<number, { team: TeamSide; index: number }>();
  const lastConflict = new Map<number, number>();
  const boundaries = new Map(
    analysisSets(state).map(
      (number) => [number, opponentCaptureBoundary(state.events, number, state.oppLineups?.[number]?.capture)] as const,
    ),
  );
  // The capture's original event may itself be deduplicated. Translate the original boundary,
  // not its ID or timestamp in the filtered replay.
  const replayBoundaries = new Map(
    [...boundaries].map(
      ([number, boundary]) =>
        [
          number,
          boundary === null ? null : [...replayIndices.keys()].filter((index) => index < boundary).length,
        ] as const,
    ),
  );
  const rotations = new Map<number, QuickRotation>();
  // IDS-161: without a captured lineup the light input supplies their rotation.
  const light = new Map(
    analysisSets(state).map((number) => [number, lightRotationTrack(state, number).before] as const),
  );
  // IDS-162: our rotation per rally, or per event for older data without rally IDs.
  const ownByRally = new Map<string, number | null>();
  const ownByIndex = new Map<number, number | null>();
  let unknownRotation = 0;
  let unknownOpponent = 0;

  state.events.forEach((event, index) => {
    if (set !== null && event.set !== set) return;
    if (winnerConflicts.has(index)) {
      previous.set(event.set, null);
      lastConflict.set(event.set, index);
      if (event.rallyId) ownByRally.set(`${event.set}:${event.rallyId}`, null);
      return;
    }
    const point = points.get(index);
    if (!point) return;
    const winner = point.winner;
    const replayIndex = replayIndices.get(index)!;

    const firstServe = state.lineups?.[event.set]?.firstServe ?? null;
    const serving = previous.has(event.set) ? previous.get(event.set) : firstServe;
    const phase: Phase | null = serving === 'own' ? 'bp' : serving === 'opponent' ? 'so' : null;
    if (phase) count(phaseTotals[phase], winner);
    else phaseTotals.unknown++;

    const own = courtState(replay, event.set, replayIndex);
    const opponent = oppCourt(replay, event.set, replayIndex, replayBoundaries.get(event.set));
    const ownSetters = setterPositions(state, own.positions);
    const uncertainRotation = uncertain.get(event.set);
    const conflictIndex = lastConflict.get(event.set);
    const ownRotation =
      ownSetters.length === 1 && uncertainRotation?.team !== 'own' && conflictIndex === undefined
        ? ownSetters[0]
        : null;
    const boundary = boundaries.get(event.set);
    const captured = !!state.oppLineups?.[event.set]?.capture && boundary != null && index >= boundary;
    const opponentUncertain =
      boundary == null ||
      (uncertainRotation?.team === 'opponent' && uncertainRotation.index >= boundary) ||
      (conflictIndex !== undefined && conflictIndex >= boundary);
    const fullRotation =
      captured && opponent.has && !opponentUncertain && opponent.roles.filter((role) => role === 'S').length === 1
        ? opponent.rotation
        : null;
    const opponentRotation = captured ? fullRotation : (light.get(event.set)?.get(index)?.rotation ?? null);
    if (event.rallyId) ownByRally.set(`${event.set}:${event.rallyId}`, ownRotation);
    else ownByIndex.set(index, ownRotation);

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

  // Older actions without a rally ID belong to the next point, unless the court changed in between.
  const nextPoint = new Map<number, number | null>();
  for (let index = state.events.length - 1; index >= 0; index--) {
    const event = state.events[index];
    if (event.kind === 'sub' || event.kind === 'rotate') nextPoint.set(event.set, null);
    else if (!event.rallyId && points.has(index)) nextPoint.set(event.set, ownByIndex.get(index) ?? null);
    else if (!event.rallyId && event.kind === 'stat') ownByIndex.set(index, nextPoint.get(event.set) ?? null);
  }

  return { phaseTotals, rotations: [...rotations.values()], unknownRotation, unknownOpponent, ownByRally, ownByIndex };
}

export function rotationExtremes(rows: QuickRotation[]) {
  const compare = (a: QuickRotation, b: QuickRotation) => b.won * a.total - a.won * b.total;
  const ranked = rows.filter((row) => row.total > 0).sort((a, b) => compare(a, b) || a.rotation - b.rotation);
  const tied = new Set(
    ranked
      .filter(
        (row, index) =>
          (index > 0 && compare(row, ranked[index - 1]) === 0) ||
          (index + 1 < ranked.length && compare(row, ranked[index + 1]) === 0),
      )
      .map((row) => row.rotation),
  );
  if (ranked.length < 2 || compare(ranked[0], ranked[ranked.length - 1]) === 0) {
    return { strongest: [], weakest: [], observations: ranked, tied };
  }
  const size = ranked.length >= 4 ? 2 : 1;
  const strongest = ranked.slice(0, size);
  const weakest = ranked.slice(-size).sort((a, b) => compare(b, a) || a.rotation - b.rotation);
  return { strongest, weakest, observations: [], tied };
}
