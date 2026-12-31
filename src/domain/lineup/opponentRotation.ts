import { pointWinner } from '../match/scoring';
import { terminalPoints } from '../analysis/pointDistribution';
import { OPP_DEFAULT_ROLES, type OppRole, type TeamSide } from '../../contracts/lineup';
import { type GameState } from '../../contracts/match';

// IDS-161: the opponent rotation without individual opponent scouting.
// Why: a rotation is the setter's current position (1-6), also during a double switch,
// so light input, full scouting and our own team count rotations the same way.
export type LightRotation = { rotation: number | null; double: boolean };

export const ROTATIONS = [1, 2, 3, 4, 5, 6] as const;
export const isRotation = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 6;

// A side-out moves the setter from P1 to P6, P6 to P5, and so on.
const afterSideOut = (rotation: number) => (rotation === 1 ? 6 : rotation - 1);
// Usual double switch: the setter now plays from the opposite position. The same step undoes it.
export const oppositeRotation = (rotation: number) => (rotation > 3 ? rotation - 3 : rotation + 3);

/** Roles at P1..P6 for the app's standard order (setter, outside, middle, opposite, outside, middle).
 * During a double switch only setter and opposite trade places. */
export function lightRoles({ rotation, double }: LightRotation & { rotation: number }): OppRole[] {
  const base = double ? oppositeRotation(rotation) : rotation;
  return ROTATIONS.map((position) => {
    const role = OPP_DEFAULT_ROLES[(position - base + 6) % 6];
    return double && role === 'S' ? 'OPP' : double && role === 'OPP' ? 'S' : role;
  });
}

/** Replay of the light input for one set. `before` holds the state in front of every event of the set. */
export function lightRotationTrack(state: GameState, set: number) {
  const { points, winnerConflicts } = terminalPoints(state.events, set);
  const start = state.oppStartRotations?.[set];
  let current: LightRotation = { rotation: isRotation(start) ? start : null, double: false };
  let serving: TeamSide | null = state.lineups?.[set]?.firstServe ?? null;
  const before = new Map<number, LightRotation>();
  state.events.forEach((event, index) => {
    if (event.set !== set) return;
    before.set(index, current);
    if (event.kind === 'oppLight') {
      current = { rotation: isRotation(event.rotation) ? event.rotation : null, double: event.double };
      return;
    }
    if (winnerConflicts.has(index)) {
      // The winner decides who rotates. Do not guess: unknown until it is entered again.
      current = { ...current, rotation: null };
      serving = null;
      return;
    }
    if (!pointWinner(event)) return;
    const winner = points.get(index)?.winner;
    if (!winner) return; // repeated terminal event of the same rally
    if (winner === 'opponent' && serving !== 'opponent' && current.rotation !== null) {
      current = { ...current, rotation: serving === 'own' ? afterSideOut(current.rotation) : null };
    }
    serving = winner;
  });
  return { before, current };
}

/** Starting rotation for the set history. A later observation is never shown as the start. */
export function opponentStartRotation(state: GameState, set: number): number | null {
  const lineup = state.oppLineups?.[set];
  if (lineup?.capture?.kind === 'start') {
    const setters = lineup.roles.flatMap((role, index) => (role === 'S' ? [index + 1] : []));
    return setters.length === 1 ? setters[0] : null;
  }
  const start = state.oppStartRotations?.[set];
  return isRotation(start) ? start : null;
}
