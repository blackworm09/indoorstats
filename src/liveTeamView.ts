import type { CourtState } from './court';
import type { OppCourt } from './opp';
import type { OpponentRosterPlayer, Player } from './types';

// IDS-87: team view during live scouting. Shows who is on court right now (start lineup
// replayed with side-outs, rotations, subs and libero) and who is on the bench.
// Read-only helpers; actual changes go through the existing substitution events.

/** Match roster players who are not on court right now. A libero on court counts as on court. */
export function ownBench(roster: readonly Player[], court: CourtState): Player[] {
  const onCourt = new Set(court.display.filter((id): id is string => !!id));
  return roster.filter(p => !onCourt.has(p.id));
}

export interface OpponentTile {
  pos: number;                 // court position P1..P6
  target: number | 'libero';   // slot index for a sub, or the libero
  num: string;
  role: string;                // OppRole, or 'L' for the libero
}

/** Opponent court by position P1..P6, with the active libero applied. */
export function opponentTiles(c: OppCourt): OpponentTile[] {
  return [1, 2, 3, 4, 5, 6].map(pos => {
    if (c.liberoPos === pos) return { pos, target: 'libero', num: c.liberoNum, role: 'L' };
    const slot = c.posSlot[pos - 1];
    return { pos, target: slot, num: c.nums[slot] ?? '', role: c.roles[slot] ?? '' };
  });
}

/** Opponent roster players whose jersey number is not on court right now. */
export function opponentBench(roster: readonly OpponentRosterPlayer[], c: OppCourt): OpponentRosterPlayer[] {
  const onCourt = new Set(opponentTiles(c).map(tile => tile.num.trim()).filter(Boolean));
  return roster.filter(p => !onCourt.has(p.number.trim()));
}
