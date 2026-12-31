import type { GameState } from '../../contracts/match';
import { matchFinished } from './scoring';

// Match existence is not the same as a played rally or a confirmed lineup.
export function hasStoredMatch(state: GameState | null): boolean {
  return (
    !!state &&
    (!!state.matchId ||
      !!state.opponentName?.trim() ||
      !!state.events?.length ||
      !!state.setHistory?.length ||
      !!state.sets?.own ||
      !!state.sets?.opponent ||
      !!state.pending ||
      !!state.lastRally ||
      Object.keys(state.lineups ?? {}).length > 0 ||
      Object.keys(state.oppLineups ?? {}).length > 0)
  );
}

export function storedMatchStatus(state: GameState): 'prepared' | 'in-progress' | 'completed' {
  if (state.sets && matchFinished(state)) return 'completed';
  return state.events?.length ||
    state.setHistory?.length ||
    state.sets?.own ||
    state.sets?.opponent ||
    state.pending?.actions?.length ||
    state.lastRally
    ? 'in-progress'
    : 'prepared';
}
