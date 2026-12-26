import type { GameState, MatchEvent, SubEvent } from './types';
import { activePlayers } from './roster';

export function subsUsed(events: MatchEvent[], set: number): number {
  return events.filter((e) => e.kind === 'sub' && e.set === set && e.counts).length;
}

// A starter can leave once and come back once, only for her own sub.
// A sub can come in once and only go back out for the starter she replaced.
// Returns the players who may legally come in for `outId` in this set.
export interface SubMove {
  outId: string;
  inId: string;
  fix?: boolean;
}
const subStatus = (state: GameState, set: number) =>
  subStatusOf(
    (state.lineups?.[set]?.positions ?? []).filter((id): id is string => !!id),
    state.events.filter((e): e is SubEvent => e.kind === 'sub' && e.set === set && (e.counts || !!e.fix)),
  );

/** The same rules for both teams: ours by player ID, theirs by jersey number. */
export function subStatusOf(starters: readonly string[], moves: readonly SubMove[]) {
  const status: Record<string, { s: 'on' | 'out' | 'back' | 'sub-on' | 'sub-done'; tie?: string }> = {};
  starters.forEach((id) => {
    status[id] = { s: 'on' };
  });
  moves.forEach((e) => {
    if (e.fix) {
      // she simply takes over, including the tie of the player who was never there
      const taken = status[e.outId];
      delete status[e.outId];
      status[e.inId] = taken && taken.s !== 'out' && taken.s !== 'sub-done' ? taken : { s: 'on' };
      return;
    }
    const o = status[e.outId];
    if (o?.s === 'sub-on') {
      status[e.outId] = { s: 'sub-done' };
      status[e.inId] = { s: 'back' };
    } else {
      status[e.outId] = { s: 'out', tie: e.inId };
      status[e.inId] = { s: 'sub-on', tie: e.outId };
    }
  });
  return status;
}

/** The only player who may come back for `outId`, if she came in for someone. */
export function returnFor(state: GameState, set: number, outId: string): string | null {
  const entry = subStatus(state, set)[outId];
  return entry?.s === 'sub-on' ? (entry.tie ?? null) : null;
}

export function requiredReturnIds(state: GameState, set: number): string[] {
  return Object.entries(subStatus(state, set))
    .filter(([, entry]) => entry.s === 'out')
    .map(([id]) => id);
}

export function legalSubsIn(state: GameState, set: number, outId: string, courtIds: (string | null)[]): string[] {
  const status = subStatus(state, set);
  const roster = activePlayers(state);
  const me = status[outId] ?? { s: 'on' as const };
  // A starter who became libero while she was out cannot come back as a regular player.
  if (me.s === 'sub-on') return me.tie && roster.some((p) => p.id === me.tie && p.role !== 'libero') ? [me.tie] : [];
  if (me.s === 'back') return [];
  // Starter still on court: any bench player who hasn't played in this set
  return roster.filter((p) => p.role !== 'libero' && !courtIds.includes(p.id) && !status[p.id]).map((p) => p.id);
}
