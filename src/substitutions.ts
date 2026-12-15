import type { GameState, MatchEvent } from './types';
import { activePlayers } from './roster';

export function subsUsed(events: MatchEvent[], set: number): number {
  return events.filter(e => e.kind === 'sub' && e.set === set && e.counts).length;
}

// A starter can leave once and come back once, only for her own sub.
// A sub can come in once and only go back out for the starter she replaced.
// Returns the players who may legally come in for `outId` in this set.
function subStatus(state: GameState, set: number) {
  const starters = (state.lineups?.[set]?.positions ?? []).filter(Boolean) as string[];
  const status: Record<string, { s: 'on' | 'out' | 'back' | 'sub-on' | 'sub-done'; tie?: string }> = {};
  starters.forEach(id => { status[id] = { s: 'on' }; });
  state.events.forEach(e => {
    if (e.kind !== 'sub' || e.set !== set || !e.counts) return;
    const o = status[e.outId];
    if (o?.s === 'sub-on') { status[e.outId] = { s: 'sub-done' }; status[e.inId] = { s: 'back' }; }
    else { status[e.outId] = { s: 'out', tie: e.inId }; status[e.inId] = { s: 'sub-on', tie: e.outId }; }
  });
  return status;
}

export function requiredReturnIds(state: GameState, set: number): string[] {
  return Object.entries(subStatus(state, set)).filter(([, entry]) => entry.s === 'out').map(([id]) => id);
}

export function legalSubsIn(state: GameState, set: number, outId: string, courtIds: (string | null)[]): string[] {
  const status = subStatus(state, set);
  const roster = activePlayers(state);
  const me = status[outId] ?? { s: 'on' as const };
  if (me.s === 'sub-on') return roster.some(p => p.id === me.tie) && me.tie ? [me.tie] : [];
  if (me.s === 'back') return [];
  // Starter still on court: any bench player who hasn't played in this set
  return roster
    .filter(p => p.role !== 'libero' && !courtIds.includes(p.id) && !status[p.id])
    .map(p => p.id);
}
