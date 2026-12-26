import { courtState, positionOf } from '../../court';
import { catAt, oppCourt, type OppCourt } from '../../opp';
import { opponentCourtRole } from '../../opponentRoster';
import { activePlayers } from '../../roster';
import type { GameState, MatchEvent, OppLibero, OppLineup, SetLineup } from '../../types';

// Refs: IDS-87. Correct who is on court, after play has started. Not a substitution, and any player is allowed.
// - someone else was playing: she takes over from the moment the wrong player came to this place (start of the set or
//   a sub), with everything recorded since. If she was on court elsewhere in that time, it only applies from now on.
// - two players stood in each other's spot: they trade places from the start of the set and keep their own actions.
//   Only serves follow the position, because the app picks the server from the rotation.

function lastIndex(events: readonly MatchEvent[], test: (e: MatchEvent) => boolean): number {
  for (let i = events.length - 1; i >= 0; i--) if (test(events[i])) return i;
  return -1;
}

type NewEvent = { id: string; timestamp: number };
const rallyRunning = (state: GameState, set: number) =>
  state.pending?.set === set && (state.pending.actions.length > 0 || state.pending.history.length > 0);

/** Deleting this event would break the opponent capture that refers to it. */
const isAnchor = (state: GameState, id: string) =>
  Object.values(state.oppLineups ?? {}).some((l) => l.capture?.kind === 'current' && l.capture.afterEventId === id);

/** Replaces the events and keeps the copy used by Back in step with them. */
function withEvents(state: GameState, events: MatchEvent[], fix: <E extends MatchEvent>(e: E) => E): GameState {
  const last = state.lastRally;
  if (!last) return { ...state, events };
  const byId = new Map(events.map((e) => [e.id, e]));
  const actions = last.pending.actions.map((a) => (byId.get(a.id) as typeof a | undefined) ?? fix(a));
  return { ...state, events, lastRally: { ...last, pending: { ...last.pending, actions } } };
}

export function fixOwnLineup(state: GameState, set: number, a: string, b: string, event: NewEvent): GameState | null {
  const lineup = state.lineups[set];
  const roster = activePlayers(state);
  const [pa, pb] = [a, b].map((id) => roster.find((p) => p.id === id));
  if (!lineup || !pa || !pb || a === b || rallyRunning(state, set) || (pa.role === 'libero') !== (pb.role === 'libero'))
    return null;
  const court = courtState(state, set);
  let nextLineup: SetLineup = lineup;
  let from = 0; // the correction applies to events from this index on
  let drop = -1; // a sub that never happened
  let fix = <E extends MatchEvent>(e: E): E => e;

  if (court.positions.includes(a) && court.positions.includes(b)) {
    // Who stands in which starting place by now. Rotation moves places, only subs change who holds one.
    const holder = state.events.reduce(
      (held, e) =>
        e.kind === 'sub' && e.set === set && (e.counts || e.fix)
          ? held.map((id) => (id === e.outId ? e.inId : id))
          : held,
      [...lineup.positions],
    );
    const [i, j] = [holder.indexOf(a), holder.indexOf(b)];
    if (i < 0 || j < 0) return null;
    const positions = [...lineup.positions];
    [positions[i], positions[j]] = [positions[j], positions[i]];
    nextLineup = { ...lineup, positions };
  } else {
    const libero = pa.role === 'libero';
    if (!(libero ? court.liberoIds?.includes(a) : court.positions.includes(a))) return null;
    if (libero && usedLiberos(state, set).has(b)) return null; // both liberos play: use the libero rows
    const entered = libero ? -1 : lastIndex(state.events, (e) => e.kind === 'sub' && e.set === set && e.inId === a);
    from = Math.max(entered, 0);
    const entry = state.events[entered];
    const wasOnCourt =
      !libero &&
      state.events.some(
        (e, index) => index > entered && e.set === set && courtState(state, set, index).positions.includes(b),
      );
    const undoSub = entry?.kind === 'sub' && entry.outId === b;
    if (wasOnCourt || (undoSub && isAnchor(state, entry.id))) {
      return {
        ...state,
        events: [...state.events, { kind: 'sub', ...event, set, inId: b, outId: a, counts: false, fix: true }],
      };
    }
    if (undoSub) drop = entered;
    const id = <T extends string | null | undefined>(value: T): T => (value === a ? (b as T) : value);
    if (entered < 0)
      nextLineup = {
        ...lineup,
        positions: lineup.positions.map(id),
        liberoId: id(lineup.liberoId),
        ...(lineup.libero2Id === undefined ? {} : { libero2Id: id(lineup.libero2Id) }),
        liberoReplaces: lineup.liberoReplaces.map(id),
      };
    fix = (e) =>
      e.set !== set
        ? e
        : e.kind === 'stat' || e.kind === 'point'
          ? { ...e, ...(e.playerId ? { playerId: id(e.playerId) } : {}) }
          : e.kind === 'sub'
            ? { ...e, inId: id(e.inId), outId: id(e.outId) }
            : e.kind === 'libero'
              ? { ...e, liberoId: id(e.liberoId), libero2Id: id(e.libero2Id), replaces: e.replaces.map(id) }
              : e;
  }

  const kept = state.events.flatMap((original, index) =>
    index === drop ? [] : [{ original, index, event: index >= from ? fix(original) : original }],
  );
  const next = {
    ...state,
    lineups: { ...state.lineups, [set]: nextLineup },
    events: kept.map((k) => k.event),
    ...(JSON.stringify(state.templateLineup) === JSON.stringify(lineup) ? { templateLineup: nextLineup } : {}),
  };
  const events = kept.map(({ original, index, event: e }, position): MatchEvent => {
    if (e.kind !== 'stat' || e.set !== set || index < from) return e;
    const before = courtState(state, set, index);
    const after = courtState(next, set, position);
    const served = e.skill === 'serve' && original.kind === 'stat' && original.playerId === before.positions[0];
    const playerId = (served && after.positions[0]) || e.playerId;
    return {
      ...e,
      playerId,
      ...(e.pos === undefined ? {} : { pos: positionOf(after, playerId) ?? e.pos }),
      ...(e.rot === undefined || e.rot !== before.rotation ? {} : { rot: after.rotation ?? undefined }),
    };
  });
  return withEvents(next, events, fix);
}

/** Liberos with a part in this set. */
export function usedLiberos(state: GameState, set: number): Set<string> {
  const lineup = state.lineups[set];
  const ids = [lineup?.liberoId, lineup?.libero2Id];
  for (const e of state.events)
    if (e.set === set && e.kind === 'libero') ids.push(e.liberoId, e.libero2Id);
    else if (e.set === set && e.kind === 'sub' && !e.counts && !e.fix) ids.push(e.inId);
  return new Set(ids.filter((id): id is string => !!id));
}

export function usedOpponentLiberos(state: GameState, set: number): Set<string> {
  const lineup = state.oppLineups?.[set];
  const nums =
    lineup && lineup.libero.mode !== 'none'
      ? [lineup.libero.rec, lineup.libero.mode === 'two' ? lineup.libero.def : '']
      : [];
  for (const e of state.events)
    if (e.set === set && e.kind === 'oppLibero' && e.libero.mode !== 'none')
      nums.push(e.libero.rec, e.libero.mode === 'two' ? e.libero.def : '');
  return new Set(nums.filter(Boolean));
}

/** `a`: a slot on their court or a libero number. `b`: another slot, or the roster id of the player who was really there. */
export function fixOpponentLineup(
  state: GameState,
  set: number,
  a: number | string,
  b: number | string,
  event: NewEvent,
): GameState | null {
  const lineup = state.oppLineups?.[set];
  const court = oppCourt(state, set);
  if (!lineup || !court.has || a === b || rallyRunning(state, set)) return null;
  let nextLineup: OppLineup = lineup;
  let from = 0;
  let drop = -1;
  let fix: <E extends MatchEvent>(e: E) => E;

  if (typeof a === 'number' && typeof b === 'number') {
    const slot = <T extends number | null | undefined>(s: T): T => (s === a ? (b as T) : s === b ? (a as T) : s);
    const libero = (l: OppLibero): OppLibero => ({ ...l, replaces: l.replaces.map(slot) });
    const trade = <T>(list: T[]) => list.map((_, i) => list[slot(i)]);
    nextLineup = { ...lineup, nums: trade(lineup.nums), roles: trade(lineup.roles), libero: libero(lineup.libero) };
    fix = (e) =>
      e.set !== set
        ? e
        : e.kind === 'oppAttack' || e.kind === 'oppSub'
          ? { ...e, slot: slot(e.slot) }
          : e.kind === 'oppLibero'
            ? { ...e, libero: libero(e.libero) }
            : e.kind === 'stat' && e.oppPassSlot !== undefined
              ? { ...e, oppPassSlot: slot(e.oppPassSlot) }
              : e;
  } else {
    const player = state.oppRoster?.find((p) => p.id === b);
    const wrong = typeof a === 'number' ? court.nums[a] : a;
    if (!player || !wrong || wrong === '?' || (typeof a === 'number') === (player.role === 'libero')) return null;
    if (typeof a === 'string' && usedOpponentLiberos(state, set).has(player.number)) return null;
    const role = opponentCourtRole(player);
    const entered =
      typeof a === 'string'
        ? -1
        : lastIndex(
            state.events,
            (e) => e.kind === 'oppSub' && e.set === set && e.slot === a && e.num === wrong && !e.fix,
          );
    from = Math.max(entered, 0);
    if (typeof a === 'number') {
      const wasOnCourt = state.events.some(
        (e, index) => index > entered && e.set === set && oppCourt(state, set, index).nums.includes(player.number),
      );
      const undoSub = entered >= 0 && oppCourt(state, set, entered).nums[a] === player.number;
      if (wasOnCourt || (undoSub && isAnchor(state, state.events[entered].id))) {
        return role
          ? {
              ...state,
              events: [
                ...state.events,
                { kind: 'oppSub', ...event, set, slot: a, num: player.number, role, fix: true },
              ],
            }
          : null;
      }
      if (undoSub) drop = entered;
    }
    const num = (n: string) => (n === wrong ? player.number : n);
    const libero = (l: OppLibero): OppLibero => ({ ...l, rec: num(l.rec), def: num(l.def) });
    if (entered < 0)
      nextLineup = {
        ...lineup,
        nums: lineup.nums.map(num),
        roles: lineup.roles.map((r, i) => (lineup.nums[i] === wrong && role ? role : r)),
        libero: libero(lineup.libero),
      };
    fix = (e) =>
      e.set !== set
        ? e
        : e.kind === 'oppAttack'
          ? { ...e, num: num(e.num) }
          : e.kind === 'oppSub'
            ? { ...e, num: num(e.num), role: e.num === wrong && role ? role : e.role }
            : e.kind === 'oppLibero'
              ? { ...e, libero: libero(e.libero) }
              : e.kind === 'point' && e.oppNum !== undefined
                ? { ...e, oppNum: num(e.oppNum) }
                : e.kind === 'stat' && e.oppPassNum !== undefined
                  ? { ...e, oppPassNum: num(e.oppPassNum) }
                  : e;
  }

  const kept = state.events.flatMap((original, index) =>
    index === drop ? [] : [{ original, index, event: index >= from ? fix(original) : original }],
  );
  const next = { ...state, oppLineups: { ...state.oppLineups, [set]: nextLineup }, events: kept.map((k) => k.event) };
  const category = (c: OppCourt, slot: number) => catAt(c.roles[slot], c.posSlot.indexOf(slot));
  const events = kept.map(({ original, index, event: e }, position): MatchEvent => {
    if (e.kind !== 'oppAttack' || original.kind !== 'oppAttack' || e.set !== set || index < from) return e;
    const before = oppCourt(state, set, index);
    const after = oppCourt(next, set, position);
    if (!before.has || !after.has) return e;
    return {
      ...e,
      rot: e.rot === before.rotation ? after.rotation : e.rot,
      cat:
        e.slot !== null && original.slot !== null && e.cat === category(before, original.slot)
          ? category(after, e.slot)
          : e.cat,
    };
  });
  return withEvents(next, events, fix);
}
