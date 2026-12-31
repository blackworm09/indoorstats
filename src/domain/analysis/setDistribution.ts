import type { GameState } from '../../contracts/match';
import type { OppCat } from '../../contracts/lineup';
import { firstBallAttacks, passScale } from './firstBall';

// Why: after # and + the setter can use everybody. After ! the quick attack is gone.
// After − the high ball is obvious for the block, so it is left out. Refs: IDS-213
type SetQuality = 'good' | 'ok';

export interface FirstBallSet {
  id: string; // our player ID or their jersey number
  rotation: number | null;
  quality: SetQuality;
  cat: OppCat | null;
}

export interface HitterShare {
  id: string;
  count: number;
  share: number;
  cat: OppCat | null;
}

export interface SetHint {
  id: string;
  count: number;
  total: number;
  scope: 'rotation' | 'all';
}

const MIN_SETS = 5; // same minimum as the alerts
const MAX_CHANCE = 0.1; // an even setter may show the pattern in fewer than 1 of 10 cases
const HITTERS: Record<SetQuality, number> = { good: 4, ok: 3 }; // front row, back-row options; ! without the quick

const qualityOf = (code: string | null | undefined): SetQuality | null =>
  code === '#' || code === '+' ? 'good' : code === '!' ? 'ok' : null;

export function ownFirstBallSets(state: GameState, set: number | null): FirstBallSet[] {
  return firstBallAttacks(state, set).flatMap(({ attack, pass }) => {
    const quality = qualityOf(passScale(pass));
    return quality ? [{ id: attack.playerId, rotation: attack.rot ?? null, quality, cat: null }] : [];
  });
}

/** Substituted opponents stay in: those sets happened. Attacks without a known attacker cannot be shared out. */
export function opponentFirstBallSets(state: GameState, set: number | null): FirstBallSet[] {
  return state.events.flatMap((event) => {
    if (event.kind !== 'oppAttack' || (set !== null && event.set !== set)) return [];
    const quality = qualityOf(event.pass);
    const id = event.num.trim();
    return quality && id && id !== '?' ? [{ id, rotation: event.rot, quality, cat: event.cat }] : [];
  });
}

export const mostFrequent = <T>(values: T[]): T | null => {
  const counts = new Map<T, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
};

const byCount = (a: { id: string; count: number }, b: { id: string; count: number }) =>
  b.count - a.count || a.id.localeCompare(b.id, undefined, { numeric: true });

export function hitterShares(sets: readonly FirstBallSet[], quality: SetQuality, rotation?: number): HitterShare[] {
  const scope = sets.filter((s) => s.quality === quality && (rotation === undefined || s.rotation === rotation));
  return [...new Set(scope.map((s) => s.id))]
    .map((id) => {
      const mine = scope.filter((s) => s.id === id);
      return {
        id,
        count: mine.length,
        share: mine.length / scope.length,
        cat: mostFrequent(mine.flatMap((s) => (s.cat ? [s.cat] : []))),
      };
    })
    .sort(byCount);
}

/** Chance that any one of `hitters` gets at least `count` of `total` sets from an even setter (upper bound). */
export function evenSetterChance(count: number, total: number, hitters: number): number {
  const p = 1 / hitters;
  let term = (1 - p) ** total; // P(X = 0)
  let below = 0;
  for (let k = 0; k < count; k++) {
    below += term;
    term *= ((total - k) / (k + 1)) * (p / (1 - p));
  }
  return Math.min(1, hitters * Math.max(0, 1 - below));
}

/** Who probably gets the next set, or null without a clear favorite.
 * # and +: this rotation from 5 sets on, before that all rotations. !: always all rotations.
 * onCourt limits the favorite, never the total: a substituted hitter cannot get the next set. Refs: IDS-213 */
export function nextSetHint(
  sets: readonly FirstBallSet[],
  quality: SetQuality,
  rotation: number | null,
  onCourt: readonly string[] | null,
): SetHint | null {
  const here = rotation === null || quality === 'ok' ? [] : hitterShares(sets, quality, rotation);
  const sum = (rows: HitterShare[]) => rows.reduce((n, row) => n + row.count, 0);
  const scope = sum(here) >= MIN_SETS ? 'rotation' : 'all';
  const rows = scope === 'rotation' ? here : hitterShares(sets, quality);
  const total = sum(rows);
  if (total < MIN_SETS) return null;
  const available = rows.filter((row) => !onCourt || onCourt.includes(row.id));
  const top = available[0];
  if (!top || available[1]?.count === top.count) return null;
  return evenSetterChance(top.count, total, HITTERS[quality]) < MAX_CHANCE
    ? { id: top.id, count: top.count, total, scope }
    : null;
}
