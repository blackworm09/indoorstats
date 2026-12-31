import { GameState } from '../../contracts/match';
import { SetLineup, TeamSide } from '../../contracts/lineup';
import { type LiberoEvent, type SubEvent } from '../../contracts/events';
import { activePlayers, usableLineup } from '../roster/roster';
import { pointWinner } from '../match/scoring';
import { rotateSlots } from './rotation';

export interface CourtState {
  hasLineup: boolean;
  positions: (string | null)[]; // base occupants P1..P6 (no libero)
  display: (string | null)[]; // who is physically there, libero applied
  liberoId: string | null;
  liberoIds?: string[];
  liberoReplaces: string[];
  liberoSlot: number | null; // 1-6 where the libero currently is
  covered?: string | null; // who the libero stands in for, also while she rests
  liberoRests?: boolean; // off until the next point (FIVB 19.3.2.1)
  serving: TeamSide | null; // who serves the next rally
  rotation: number | null; // setter's position (1-6)
}

function applyLibero(base: (string | null)[], liberoId: string | null, replaces: string[], serving: TeamSide | null) {
  const display = [...base];
  let liberoSlot: number | null = null;
  if (liberoId) {
    // Back row = P1 (idx 0), P6 (idx 5), P5 (idx 4). The replaced player serves herself from P1.
    for (const idx of [0, 5, 4]) {
      const id = base[idx];
      if (!id || !replaces.includes(id)) continue;
      if (idx === 0 && serving === 'own') continue;
      display[idx] = liberoId;
      liberoSlot = idx + 1;
      break;
    }
  }
  return { display, liberoSlot };
}

function rotationOf(state: GameState, base: (string | null)[]): number | null {
  const idx = base.findIndex((id) => id && state.players.find((p) => p.id === id)?.role === 'setter');
  return idx >= 0 ? idx + 1 : null;
}

// Replay a set's events on top of its starting lineup.
// uptoExclusive: only replay events before this index of state.events (for "state at the time of event X")
export function courtState(state: GameState, set: number, uptoExclusive?: number): CourtState {
  const lineup: SetLineup | undefined = state.lineups?.[set];
  if (!lineup) {
    return {
      hasLineup: false,
      positions: [null, null, null, null, null, null],
      display: [null, null, null, null, null, null],
      liberoId: null,
      liberoReplaces: [],
      liberoSlot: null,
      serving: null,
      rotation: null,
    };
  }
  let positions = [...lineup.positions];
  let liberoId = lineup.liberoId;
  let libero2Id = lineup.libero2Id ?? null;
  let replaces = [...lineup.liberoReplaces];
  let serving: TeamSide | null = lineup.firstServe;
  let rests = false;

  const end = uptoExclusive ?? state.events.length;
  for (let i = 0; i < end; i++) {
    const e = state.events[i];
    if (e.set !== set) continue;
    if (e.kind === 'sub') {
      // Libero swap (doesn't count as a sub). Swapping the two liberos of a by-phase setup trades their roles
      if (e.outId === liberoId) {
        if (e.inId === libero2Id) libero2Id = liberoId;
        liberoId = e.inId;
        continue;
      }
      if (e.outId === libero2Id) {
        if (e.inId === liberoId) liberoId = libero2Id;
        libero2Id = e.inId;
        continue;
      }
      positions = positions.map((id) => (id === e.outId ? e.inId : id));
      replaces = replaces.map((id) => (id === e.outId ? e.inId : id)); // sub inherits the libero swap
      if (!e.fix) rests = !!e.liberoRests;
      continue;
    }
    if (e.kind === 'libero') {
      liberoId = e.liberoId;
      libero2Id = e.libero2Id;
      replaces = [...e.replaces];
      rests = !!e.liberoRests;
      continue;
    }
    if (e.kind === 'rotate') {
      positions = rotateSlots(positions, e.delta);
      continue;
    }
    const winner = pointWinner(e);
    if (winner) {
      if (serving === 'opponent' && winner === 'own') positions = rotateSlots(positions, 1); // side-out
      serving = winner;
      rests = false;
    }
  }

  // Two liberos by phase: defence libero when we serve, receive libero when they serve
  const active = serving === 'own' && libero2Id ? libero2Id : liberoId;
  const applied = applyLibero(positions, active, replaces, serving);
  const covered = applied.liberoSlot ? positions[applied.liberoSlot - 1] : null;
  const { display, liberoSlot } = rests ? { display: [...positions], liberoSlot: null } : applied;
  return {
    hasLineup: true,
    positions,
    display,
    liberoId: active,
    liberoIds: [liberoId, libero2Id].filter((id): id is string => !!id),
    liberoReplaces: replaces,
    liberoSlot,
    covered,
    liberoRests: rests && !!covered,
    serving,
    rotation: rotationOf(state, positions),
  };
}

/** Index of the last point in this set, or -1. */
export function lastPointIndex(state: GameState, set: number): number {
  for (let i = state.events.length - 1; i >= 0; i--)
    if (state.events[i].set === set && pointWinner(state.events[i])) return i;
  return -1;
}

/** Adds the event and marks whether the libero has to sit out the next rally because of it. */
export function appendWithLiberoRest(state: GameState, event: SubEvent | LiberoEvent): GameState {
  const point = lastPointIndex(state, event.set);
  const last = point < 0 ? null : courtState(state, event.set, point);
  const next = { ...state, events: [...state.events, event] };
  const before = last?.liberoSlot ? last.covered : null;
  const after = courtState(next, event.set).covered;
  return before && after && before !== after
    ? { ...next, events: [...state.events, { ...event, liberoRests: true }] }
    : next;
}

export function positionOf(court: CourtState, playerId: string): number | null {
  const i = court.display.indexOf(playerId);
  return i >= 0 ? i + 1 : null;
}

// One entry per point in the set: rotation + who served, for the per-rotation report
interface PointLog {
  set: number;
  rotation: number | null;
  serving: TeamSide | null;
  winner: TeamSide;
}

export function pointLog(state: GameState): PointLog[] {
  const out: PointLog[] = [];
  const sets = Array.from(new Set(state.events.map((e) => e.set)));
  for (const set of sets) {
    const lineup = state.lineups?.[set];
    if (!lineup) continue;
    let positions = [...lineup.positions];
    let serving: TeamSide | null = lineup.firstServe;
    let liberoId = lineup.liberoId;
    for (const e of state.events) {
      if (e.set !== set) continue;
      if (e.kind === 'sub') {
        if (e.outId === liberoId) {
          liberoId = e.inId;
          continue;
        }
        positions = positions.map((id) => (id === e.outId ? e.inId : id));
        continue;
      }
      if (e.kind === 'libero') {
        liberoId = e.liberoId;
        continue;
      }
      if (e.kind === 'rotate') {
        positions = rotateSlots(positions, e.delta);
        continue;
      }
      const winner = pointWinner(e);
      if (!winner) continue;
      out.push({ set, rotation: rotationOf(state, positions), serving, winner });
      if (serving === 'opponent' && winner === 'own') positions = rotateSlots(positions, 1);
      serving = winner;
    }
  }
  return out;
}

// Set 1 starts empty. Later sets start from the previous set's lineup.
// First serve alternates in sets 2-4 (whoever received first serves first). Set 5 is a new toss: asked again.
export function defaultLineup(state: GameState, set: number): SetLineup {
  const prev = set > 1 ? state.lineups?.[set - 1] : undefined;
  const flip = (t: TeamSide | null): TeamSide | null => (t === 'own' ? 'opponent' : t === 'opponent' ? 'own' : null);
  const roster = activePlayers(state);
  if (prev) {
    const next = {
      ...prev,
      positions: [...prev.positions],
      liberoReplaces: [...prev.liberoReplaces],
      firstServe: set <= 4 ? flip(prev.firstServe) : null,
    };
    return state.activeRosterIds === undefined ? next : usableLineup(next, roster);
  }
  // Keep the saved fallback for an existing match without a first-set lineup.
  const tpl = set === 1 ? state.templateLineup : null;
  if (tpl) {
    return usableLineup({ ...tpl, firstServe: null }, roster);
  }
  const libs = roster.filter((p) => p.role === 'libero').map((p) => p.id);
  return { ...emptyStartingLineup(), liberoId: libs[0] ?? null, libero2Id: libs[1] ?? null };
}

// IDS-134 R5: choose a libero explicitly in the initial setup of a new match.
export function emptyStartingLineup(): SetLineup {
  return {
    positions: [null, null, null, null, null, null],
    liberoId: null,
    libero2Id: null,
    liberoReplaces: [],
    firstServe: null,
  };
}
