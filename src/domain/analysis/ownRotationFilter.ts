import { quickPoints, type QuickRotation } from './quickAnalysis';
import type { GameState } from '../../contracts/match';

/** IDS-162: keep only actions and points that certainly belong to one of our rotations.
 * Why: the rotation comes from the complete replay first. Filtering events before the replay would shift it.
 * Subs, rotations and other side events stay, because they carry the lineup context. */
export function inOwnRotation(
  state: GameState,
  points: ReturnType<typeof quickPoints>,
  rotation: number | null,
): GameState {
  if (rotation === null) return state;
  const ownRotation = (event: GameState['events'][number], index: number) =>
    (event.rallyId ? points.ownByRally.get(`${event.set}:${event.rallyId}`) : points.ownByIndex.get(index)) ?? null;
  return {
    ...state,
    events: state.events.filter(
      (event, index) =>
        (event.kind !== 'stat' && event.kind !== 'point' && event.kind !== 'oppAttack') ||
        ownRotation(event, index) === rotation,
    ),
  };
}

/** Best and weakest observed win rate. Ties share the mark. No mark without a real difference. */
export function rotationMarks(rows: readonly QuickRotation[]) {
  const seen = rows.filter((row) => row.total > 0);
  const compare = (a: QuickRotation, b: QuickRotation) => a.won * b.total - b.won * a.total;
  const sorted = [...seen].sort(compare);
  const low = sorted[0],
    high = sorted[sorted.length - 1];
  if (seen.length < 2 || compare(low, high) === 0) return { best: new Set<number>(), weakest: new Set<number>() };
  return {
    best: new Set(seen.filter((row) => compare(row, high) === 0).map((row) => row.rotation)),
    weakest: new Set(seen.filter((row) => compare(row, low) === 0).map((row) => row.rotation)),
  };
}
