import { receptionAttacks } from './matchStats';
import type { GameState } from '../../contracts/match';
import type { ScaleCode, StatEvent } from '../../contracts/events';

export interface Share {
  won: number;
  total: number;
}

export const passScale = (pass: StatEvent): ScaleCode =>
  (pass.code as ScaleCode | undefined) ?? (pass.grade === 'plus' ? '+' : pass.grade === 'minus' ? '=' : '!');

const isKill = (attack: StatEvent) => (attack.code ? attack.code === 'kill' : attack.grade === 'plus');

/** Why: an overpass or an ace gives us no first ball, so a later attack in that rally is transition. */
export const firstBallAttacks = (state: GameState, set: number | null) =>
  receptionAttacks(state.events).filter(
    ({ attack, pass }) => (set === null || attack.set === set) && passScale(pass) !== '/' && passScale(pass) !== '=',
  );

/** First-ball side-out: kills with the first attack after reception per opponent serve in play.
 * Aces against us count in the total, their serve errors do not. Refs: IDS-213 */
export function firstBallSideOut(state: GameState, set: number | null): Share {
  // Older passes without a rally ID cannot be linked to an attack, so they stay out of both numbers.
  const receptions = state.events.filter(
    (event) =>
      event.kind === 'stat' && event.skill === 'pass' && !!event.rallyId && (set === null || event.set === set),
  );
  return {
    won: firstBallAttacks(state, set).filter(({ attack }) => isKill(attack)).length,
    total: receptions.length,
  };
}

/** The same number for the opponent. Null without scouted attacks, because a missing attack is not a zero. */
export function opponentFirstBallSideOut(state: GameState, set: number | null): Share | null {
  const scouted = new Set<string>();
  const kills = new Set<string>();
  for (const event of state.events) {
    if (event.kind !== 'oppAttack' || !event.rallyId || (set !== null && event.set !== set)) continue;
    const key = `${event.set}:${event.rallyId}`;
    scouted.add(key);
    if (event.code === 'kill' && event.pass && event.pass !== '/' && event.pass !== '=') kills.add(key);
  }
  if (!scouted.size) return null;
  const inPlay = state.events.filter(
    (event) =>
      event.kind === 'stat' &&
      event.skill === 'serve' &&
      !!event.rallyId &&
      (set === null || event.set === set) &&
      !(event.code ? event.code === '=' : event.grade === 'minus'),
  );
  return { won: kills.size, total: inPlay.length };
}
