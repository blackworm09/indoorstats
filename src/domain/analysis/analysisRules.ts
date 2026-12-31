import type { OppCat } from '../../contracts/lineup';
import type { GameState } from '../../contracts/match';

// IDS-213: use the same sample warning and scouting criteria across analysis views.
const MIN_SAMPLE = 5;
export const lowSample = (sample: number) => sample < MIN_SAMPLE;

/** A pipe is an outside attacking from the back row. */
export const catRole = (cat: OppCat | null) => (cat === 'PIPE' ? 'OH' : cat);

export const isScouted = (state: GameState) =>
  !!state.oppScout || state.events.some((event) => event.kind === 'oppAttack' && !!event.num.trim());
