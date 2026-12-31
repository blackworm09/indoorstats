import type { GameState } from '../../contracts/match';
import type { MatchEvent, SubEvent } from '../../contracts/events';
import { activePlayers } from '../roster/roster';

export function subsUsed(events: MatchEvent[], set: number): number {
  return events.filter((e) => e.kind === 'sub' && e.set === set && e.counts).length;
}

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

// IDS-167: only use with a known starting lineup. Keys are own IDs or opponent jersey numbers.
export function substitutionRule(status: ReturnType<typeof subStatusOf>, outId: string) {
  const entry = status[outId];
  if (entry?.s === 'sub-on') return { kind: 'return', key: entry.tie } as const;
  if (entry?.s === 'back') return { kind: 'blocked' } as const;
  return { kind: 'bench' } as const;
}

/** The only player who may come back for `outId`, if she came in for someone. */
export function returnFor(state: GameState, set: number, outId: string): string | null {
  const rule = substitutionRule(subStatus(state, set), outId);
  return rule.kind === 'return' ? (rule.key ?? null) : null;
}

export function requiredReturnIds(state: GameState, set: number): string[] {
  return Object.entries(subStatus(state, set))
    .filter(([, entry]) => entry.s === 'out')
    .map(([id]) => id);
}

export function legalSubsIn(state: GameState, set: number, outId: string, courtIds: (string | null)[]): string[] {
  const status = subStatus(state, set);
  const roster = activePlayers(state);
  const rule = substitutionRule(status, outId);
  // A starter who became libero while she was out cannot come back as a regular player.
  if (rule.kind === 'return')
    return rule.key && roster.some((p) => p.id === rule.key && p.role !== 'libero') ? [rule.key] : [];
  if (rule.kind === 'blocked') return [];
  // Starter still on court: any bench player who hasn't played in this set
  return roster.filter((p) => p.role !== 'libero' && !courtIds.includes(p.id) && !status[p.id]).map((p) => p.id);
}
