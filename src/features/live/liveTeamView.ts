import type { CourtState } from '../../domain/lineup/court';
import type { OppCourt } from '../../domain/lineup/opponentCourt';
import { opponentLiberoSwap } from '../../domain/roster/opponentRoster';
import { compareJerseys } from '../../domain/roster/roster';
import type { OpponentRosterPlayer, Player } from '../../contracts/lineup';

// IDS-87: team view during live scouting. Shows who is on court right now (start lineup
// replayed with side-outs, rotations, subs and libero) and who is on the bench.
// Read-only helpers; actual changes go through the existing substitution events.

const byNumber = (a: { number: string }, b: { number: string }) => compareJerseys(a.number, b.number);

/** Match roster players who are not on court right now, by jersey number. A libero on court counts as on court. */
export function ownBench(roster: readonly Player[], court: CourtState): Player[] {
  const onCourt = new Set(court.display.filter((id): id is string => !!id));
  return roster.filter((p) => !onCourt.has(p.id)).sort(byNumber);
}

interface OpponentTile {
  pos: number; // court position P1..P6
  target: number | 'libero'; // slot index for a sub, or the libero
  num: string;
  role: string; // OppRole, or 'L' for the libero
}

/** Opponent court by position P1..P6, with the active libero applied. */
export function opponentTiles(c: OppCourt): OpponentTile[] {
  return [1, 2, 3, 4, 5, 6].map((pos) => {
    if (c.liberoPos === pos) return { pos, target: 'libero', num: c.liberoNum, role: 'L' };
    const slot = c.posSlot[pos - 1];
    return { pos, target: slot, num: c.nums[slot] ?? '', role: c.roles[slot] ?? '' };
  });
}

/** Opponent roster players whose jersey number is not on court right now, by jersey number. */
export function opponentBench(roster: readonly OpponentRosterPlayer[], c: OppCourt): OpponentRosterPlayer[] {
  const onCourt = new Set(
    opponentTiles(c)
      .map((tile) => tile.num.trim())
      .filter(Boolean),
  );
  return roster.filter((p) => !onCourt.has(p.number.trim())).sort(byNumber);
}

/** Who may come in for a tapped court player. Tapping the libero offers another libero, or a sub for the player under her. */
export function ownSubOptions({
  court,
  roster,
  outId,
  legalFor,
  returnFor,
}: {
  court: CourtState;
  roster: readonly Player[];
  outId: string | null;
  legalFor: (outId: string) => string[];
  returnFor: (outId: string) => string | null;
}) {
  const onLibero = roster.some((p) => p.id === outId && p.role === 'libero');
  const subFor = onLibero ? (court.covered ?? null) : outId;
  const eligible = [
    ...(onLibero
      ? ownBench(roster, court)
          .filter((p) => p.role === 'libero')
          .map((p) => p.id)
      : []), // never counts as a sub
    ...(subFor ? legalFor(subFor) : []),
  ];
  return { onLibero, subFor, eligible, returning: subFor ? returnFor(subFor) : null };
}

export type LegalOpponent = (slot: number) => { players: OpponentRosterPlayer[]; returning: string | null };

/** The same for the opponent, by slot. */
export function opponentSubOptions(
  c: OppCourt,
  roster: readonly OpponentRosterPlayer[],
  target: number | 'libero' | null,
  legal: LegalOpponent,
) {
  const onLibero = target === 'libero';
  const subFor = onLibero ? (c.covered ?? null) : target;
  const subs = subFor === null ? { players: [], returning: null } : legal(subFor);
  const eligible = [...(onLibero ? roster.filter((p) => opponentLiberoSwap(c, p)) : []), ...subs.players].map(
    (p) => p.id,
  );
  return { onLibero, subFor, eligible, returning: subs.returning };
}
