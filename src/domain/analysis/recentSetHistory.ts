import type { MatchEvent, PointEvent, StatEvent } from '../../contracts/events';
import type { TeamSide } from '../../contracts/lineup';

import { pointWinner } from '../match/scoring';

const directErrorMarker = { en: 'Err', de: 'Fehl.', directError: true } as const;

export const pointHistoryCauses = {
  ace: { en: 'Ace', de: 'Ass', label: 'Ace', directError: false },
  attack: { en: 'Kill', de: 'Ang', label: 'Attack point', directError: false },
  block: { en: 'Blk', de: 'Blk', label: 'Block point', directError: false },
  serveError: { ...directErrorMarker, label: 'Service error' },
  attackError: { ...directErrorMarker, label: 'Attack error' },
  opponentError: { ...directErrorMarker, label: 'Their fault' },
  ownError: { ...directErrorMarker, label: 'Our fault' },
} as const;

type PointCause = keyof typeof pointHistoryCauses;

interface HistoryPoint {
  kind: 'point';
  id: string;
  team: TeamSide;
  cause: PointCause | undefined;
}

interface HistoryTimeout {
  kind: 'timeout';
  id: string;
  team: TeamSide;
}

export function pointCause(event: PointEvent | StatEvent): PointCause | undefined {
  if (event.kind === 'point') {
    switch (event.reason) {
      case 'opp_ace':
        return 'ace';
      case 'opp_attack_point':
        return 'attack';
      case 'opp_blocked':
        return 'block';
      case 'opp_serve_error':
        return 'serveError';
      case 'opp_attack_error':
        return 'attackError';
      case 'own_error':
        return 'ownError';
      case 'other':
        return event.team === 'own' ? 'opponentError' : 'ownError';
      default:
        return undefined;
    }
  }

  if (event.skill === 'serve') {
    if (event.code === '#') return 'ace';
    if (event.code === '=') return 'serveError';
  }
  if (event.skill === 'attack') {
    if (event.code === 'kill') return 'attack';
    if (event.code === 'blk') return 'block';
    if (event.code === 'err') return 'attackError';
  }
}

// Why: Derive the strip from saved events so Back, Undo and Redo follow the set.
// Refs: IDS-98
export function recentSetHistory(
  events: readonly MatchEvent[],
  set: number,
  limit = 10,
): (HistoryPoint | HistoryTimeout)[] {
  const entries: (HistoryPoint | HistoryTimeout)[] = [];
  let pointCount = 0;
  for (let i = events.length - 1; i >= 0; i--) {
    const event = events[i];
    if (event.set !== set) continue;
    if (event.kind === 'timeout') {
      entries.push({ kind: 'timeout', id: event.id, team: event.team });
      continue;
    }
    if (event.kind !== 'point' && event.kind !== 'stat') continue;
    const team = pointWinner(event);
    if (!team) continue;
    if (pointCount === limit) break;
    entries.push({ kind: 'point', id: event.id, team, cause: pointCause(event) });
    pointCount++;
  }
  return entries.reverse();
}
