// Opponent scouting: their lineup, rotation replay and set distribution
import { GameState, MatchEvent, OppAttackEvent, ScaleCode, StatEvent, OppCat, OppLibero, OppLineup, OppRole, OPP_DEFAULT_ROLES, TeamSide } from './types';
import { terminalPoints } from './pointDistribution';

export const emptyOppLibero = (): OppLibero => ({ mode: 'none', rec: '', def: '', replaces: [] });
export const emptyOppLineup = (): OppLineup => ({ nums: ['', '', '', '', '', ''], roles: [...OPP_DEFAULT_ROLES], libero: { ...emptyOppLibero(), replaces: [2, 5] } });

// Prefill: this set's lineup, else the previous set's, else the standard roles
export function defaultOppLineup(state: GameState, set: number): OppLineup {
  const own = state.oppLineups?.[set];
  if (own) return structuredClone(own);
  for (let s = set - 1; s >= 1; s--) {
    const prev = state.oppLineups?.[s];
    if (prev) return structuredClone(prev);
  }
  return emptyOppLineup();
}

export const oppActive = (state: GameState, set: number) => !!state.oppScout && !!state.oppLineups?.[set];

export interface OppCourt {
  has: boolean;
  posSlot: number[];      // P(i+1) -> slot index
  nums: string[];         // by slot (after subs)
  roles: OppRole[];       // by slot
  libero: OppLibero;
  liberoNum: string;      // active libero ('' = none)
  liberoPos: number | null; // 1-6 where the libero currently plays
  serving: TeamSide | null;
  rotation: number | null; // setter's position
}

export type OppSelection = number | 'libero' | null;

export function validOppSelection(
  c: OppCourt,
  selection: OppSelection,
  receiving: boolean,
  selectedLiberoNum?: string
): OppSelection {
  if (selection === 'libero') {
    return receiving && c.liberoPos !== null &&
      c.liberoNum === selectedLiberoNum ? selection : null;
  }

  if (selection !== null && c.liberoPos !== null &&
      c.posSlot[c.liberoPos - 1] === selection) return null;

  if (!receiving && selection !== null &&
      (!c.has || !c.posSlot.includes(selection) ||
        c.nums[selection] === undefined)) return null;

  return selection;
}

export interface OppPick {
  key: string;
  slot: Exclude<OppSelection, null>;
  receiving: boolean;
  num: string;
}

/** IDS-117: Keep reception selection stable across side events. */
export function oppReceptionStepKey(
  state: GameState,
  set: number
): string {
  const stored = state.pending;

  if (stored?.set === set) {
    return JSON.stringify([
      'opp-reception', set, 'stored',
      stored.id, stored.step,
      stored.actions.length, stored.history.length
    ]);
  }

  // Side events such as rotations and substitutions do not
  // start a new rally. Actual rally events do.
  for (let i = state.events.length - 1; i >= 0; i--) {
    const event = state.events[i];

    if (event.set !== set) continue;

    if (event.kind === 'stat' ||
        event.kind === 'point' ||
        event.kind === 'oppAttack') {
      return JSON.stringify([
        'opp-reception', set, 'fresh', event.id
      ]);
    }
  }

  return JSON.stringify([
    'opp-reception', set, 'fresh', null
  ]);
}

// Discard invalid opponent picks rather than merely hiding them.
// Back or Undo must not reactivate the discarded selection.
export function reconcileOppPick(
  c: OppCourt,
  pick: OppPick | null,
  stepKey: string,
  receiving: boolean
): OppPick | null {
  if (!pick) return null;

  if (pick.receiving !== receiving || pick.key !== stepKey) return null;

  if (validOppSelection(c, pick.slot, receiving, pick.num) === null) {
    return null;
  }

  const currentNum = pick.slot === 'libero'
    ? c.liberoNum
    : c.nums[pick.slot];

  return currentNum === pick.num ? pick : null;
}

// The libero is not the regular player occupying the replaced slot.
export function oppPassAttribution(
  c: OppCourt,
  selection: OppSelection
): Pick<StatEvent, 'oppPassSlot' | 'oppPassNum'> {
  if (selection === null) return {};

  if (selection === 'libero') {
    if (c.liberoPos === null) return {};

    const num = c.liberoNum.trim();
    if (!num || num === '?' ||
        c.nums.some(n => n.trim() === num) ||
        (c.libero.mode === 'two' &&
          c.libero.rec.trim() === c.libero.def.trim())) return {};

    return { oppPassNum: num };
  }

  if (c.liberoPos !== null &&
      c.posSlot[c.liberoPos - 1] === selection) return {};

  const num = c.nums[selection];
  return num === undefined ? {} :
    { oppPassSlot: selection, oppPassNum: num };
}

const scorer = (e: MatchEvent): TeamSide | null => (e.kind === 'point' ? e.team : e.kind === 'stat' ? e.point : null);
const rot1 = (a: number[], d: number) => { const n = ((d % 6) + 6) % 6; return a.map((_, i) => a[(i + n) % 6]); };

export function opponentCaptureBoundary(events: readonly MatchEvent[], set: number, capture: OppLineup['capture']): number {
  if (capture?.kind !== 'current' || capture.afterEventId === null) return 0;
  const index = events.findIndex(event => event.set === set && event.id === capture.afterEventId);
  if (index >= 0) return index + 1;
  // Undo can remove the boundary event. Only later, timestamped changes can then follow the capture.
  const later = events.findIndex(event => event.set === set && event.timestamp > capture.at);
  return later < 0 ? events.length : later;
}

export function isCurrentOpponentLineup(state: GameState, set: number) {
  return state.events.some(event => event.set === set) ||
    (state.pending?.set === set && state.pending.actions.length > 0);
}

function inPositionOrder(c: OppCourt): OppLineup {
  return {
    nums: c.posSlot.map(slot => c.nums[slot]),
    roles: c.posSlot.map(slot => c.roles[slot]),
    libero: { ...c.libero, replaces: c.libero.replaces.map(slot => c.posSlot.indexOf(slot)) },
  };
}

export function opponentLineupForCapture(state: GameState, set: number) {
  if (state.oppLineups?.[set] && isCurrentOpponentLineup(state, set)) return inPositionOrder(oppCourt(state, set));
  return defaultOppLineup(state, set);
}

// IDS-119 RV-B01: infer no pre-capture roles from a first or contradictory late snapshot.
export function captureOpponentLineup(state: GameState, set: number, lineup: OppLineup, at: number): OppLineup {
  if (!isCurrentOpponentLineup(state, set)) return { ...lineup, capture: { kind: 'start' } };
  const events = state.events.filter(event => event.set === set);
  const previous = state.oppLineups?.[set];
  const { points, conflicts } = terminalPoints(events, set);
  if (previous?.capture && state.lineups?.[set]?.firstServe && !conflicts
    && points.size === events.filter(scorer).length) {
    const court = oppCourt(state, set);
    // Invert the replayed slot permutation to compare in the old anchor's coordinates.
    // Substitutions can only be verified here because the prior recorded roles are available.
    const order = court.nums.map((_, slot) => court.posSlot.indexOf(slot));
    const sameSlots = order.every((position, slot) => lineup.nums[position] === court.nums[slot]
      && lineup.roles[position] === court.roles[slot]);
    const sameLibero = lineup.libero.mode === court.libero.mode && lineup.libero.rec === court.libero.rec
      && lineup.libero.def === court.libero.def
      && lineup.libero.replaces.length === court.libero.replaces.length
      && lineup.libero.replaces.every(position => court.libero.replaces.includes(court.posSlot[position]));
    if (sameSlots && sameLibero) return previous;
  }
  return { ...lineup, capture: { kind: 'current', afterEventId: events.at(-1)?.id ?? null, at } };
}

export function oppCourt(state: GameState, set: number, uptoExclusive?: number): OppCourt {
  const lu = state.oppLineups?.[set];
  const firstServe = state.lineups?.[set]?.firstServe ?? null;
  if (!lu) return { has: false, posSlot: [0, 1, 2, 3, 4, 5], nums: ['', '', '', '', '', ''], roles: [...OPP_DEFAULT_ROLES], libero: emptyOppLibero(), liberoNum: '', liberoPos: null, serving: firstServe, rotation: null };
  let posSlot = [0, 1, 2, 3, 4, 5];
  const nums = [...lu.nums];
  const roles = [...lu.roles];
  let libero = { ...lu.libero, replaces: [...lu.libero.replaces] };
  let serving: TeamSide | null = firstServe;
  const end = uptoExclusive ?? state.events.length;
  const boundary = opponentCaptureBoundary(state.events, set, lu.capture);
  for (let i = 0; i < end; i++) {
    const e = state.events[i];
    if (e.set !== set) continue;
    if (i < boundary) {
      serving = scorer(e) ?? serving;
      continue;
    }
    if (e.kind === 'oppSub') { nums[e.slot] = e.num; roles[e.slot] = e.role; continue; }
    if (e.kind === 'oppRotate') { posSlot = rot1(posSlot, e.delta); continue; }
    if (e.kind === 'oppLibero') { libero = { ...e.libero, replaces: [...e.libero.replaces] }; continue; }
    const w = scorer(e);
    if (w) {
      if (serving === 'own' && w === 'opponent') posSlot = rot1(posSlot, 1); // their side-out
      serving = w;
    }
  }
  const liberoNum = libero.mode === 'none' ? '' : libero.mode === 'two' && serving === 'opponent' ? libero.def : libero.rec;
  let liberoPos: number | null = null;
  if (libero.mode !== 'none') {
    for (const idx of [0, 5, 4]) { // back row P1, P6, P5; the replaced player serves herself
      if (!libero.replaces.includes(posSlot[idx])) continue;
      if (idx === 0 && serving === 'opponent') continue;
      liberoPos = idx + 1; break;
    }
  }
  const sIdx = posSlot.findIndex(s => roles[s] === 'S');
  return { has: true, posSlot, nums, roles, libero, liberoNum, liberoPos, serving, rotation: sIdx >= 0 ? sIdx + 1 : null };
}

export const FRONT = [1, 2, 3]; // position indexes of P2, P3, P4
export function catAt(role: OppRole, posIdx: number): OppCat {
  if (role === 'OH') return FRONT.includes(posIdx) ? 'OH' : 'PIPE';
  return role;
}

// Who plays where in rotation r (setter at P r), with the current numbers
export function oppAtRotation(c: OppCourt, r: number): number[] {
  const sSlot = c.roles.findIndex(x => x === 'S');
  if (sSlot < 0) return c.posSlot;
  const base = [0, 1, 2, 3, 4, 5]; // starting order around the court
  const sStart = base.indexOf(sSlot);
  // shift so the setter's slot lands at index r-1
  const shift = sStart - (r - 1);
  return rot1(base, shift);
}

export const OPP_CATS: OppCat[] = ['OH', 'OPP', 'MB', 'PIPE'];
export type OppPhase = 'all' | 'good' | 'bad';
const inPhase = (e: OppAttackEvent, ph: OppPhase) =>
  ph === 'all' ? true : ph === 'good' ? e.pass === '#' || e.pass === '+' : e.pass === '-' || e.pass === '!';

export interface Line { n: number; kill: number; err: number; nums: Record<string, number> } // nums = attacks per jersey number
const eff = (l: Line) => (l.n ? (l.kill - l.err) / l.n : null);
export const effOf = eff;

// Only players on court now count: after a sub, the player who left drops out (as-is view)
const onCourtNow = (c: OppCourt | null, set: number | null) => (e: OppAttackEvent) => {
  if (!c) return true;
  if (!e.num) return false;
  if (set !== null && e.set === set && e.slot !== null) return c.nums[e.slot] === e.num;
  return c.nums.includes(e.num); // other sets: same number still on court
};
const attacks = (state: GameState, set: number | null, ph: OppPhase, c: OppCourt | null = null) =>
  state.events.filter((e): e is OppAttackEvent => e.kind === 'oppAttack' && (set === null || e.set === set) && inPhase(e, ph) && onCourtNow(c, set)(e));

// Per rotation: share by attacker type (only tapped attackers count)
export function oppDistribution(state: GameState, set: number | null, ph: OppPhase, c: OppCourt | null = null) {
  const out: Record<number, { total: number; cats: Record<OppCat, Line> }> = {};
  for (let r = 1; r <= 6; r++) out[r] = { total: 0, cats: { OH: z(), OPP: z(), MB: z(), PIPE: z(), S: z() } };
  for (const e of attacks(state, set, ph, c)) {
    if (!e.rot || !e.cat) continue;
    const b = out[e.rot]; b.total++;
    add(b.cats[e.cat], e);
  }
  return out;
}

// Live tiles: per slot in this rotation, this set, after their # / + pass only
export function oppSlotShares(state: GameState, set: number, rot: number | null, c: OppCourt | null = null) {
  const by: Record<number, Line> = {};
  let total = 0;
  for (const e of attacks(state, set, 'good', c)) {
    if (e.rot !== rot || e.slot === null) continue;
    total++;
    add(by[e.slot] ??= z(), e);
  }
  return { total, by };
}

function z(): Line { return { n: 0, kill: 0, err: 0, nums: {} }; }
function add(l: Line, e: OppAttackEvent) { l.n++; if (e.num) l.nums[e.num] = (l.nums[e.num] ?? 0) + 1; if (e.code === 'kill') l.kill++; if (e.code === 'err' || e.code === 'blk') l.err++; }

// Who actually attacked in a cell, most attacks first ('#11 · #17' after a sub)
export const numsOf = (l: Line) => Object.entries(l.nums).sort((a, b) => b[1] - a[1]).map(([n]) => n);

// Their passing (our serves rated by their pass). Team = all passes; players = tapped passers on court now
export interface OppPassRow { id: string; name: string; n: number; counts: Record<ScaleCode, number> }
export function oppPassRows(state: GameState, set: number | null, c: OppCourt | null): OppPassRow[] {
  const evs = state.events.filter((e): e is StatEvent => e.kind === 'stat' && e.skill === 'serve' && !!e.oppPass && (set === null || e.set === set));
  const empty = (): Record<ScaleCode, number> => ({ '=': 0, '/': 0, '-': 0, '!': 0, '+': 0, '#': 0 });
  const team: OppPassRow = { id: 'team', name: 'Team', n: 0, counts: empty() };
  const by: Record<string, OppPassRow> = {};
  const liberoNums = c?.libero.mode === 'two'
    ? [c.libero.rec, c.libero.def]
    : c?.libero.mode === 'one' ? [c.libero.rec] : [];
  for (const e of evs) {
    team.n++; team.counts[e.oppPass!]++;
    const num = e.oppPassNum;
    if (!num || num === '?') continue;
    const now = !c ? true : set !== null && e.set === set && e.oppPassSlot !== undefined ? c.nums[e.oppPassSlot] === num : c.nums.includes(num) || (e.oppPassSlot === undefined && liberoNums.includes(num));
    if (!now) continue;
    const r = (by[num] ??= { id: num, name: `#${num}`, n: 0, counts: empty() });
    r.n++; r.counts[e.oppPass!]++;
  }
  const pos = (r: OppPassRow) => (r.n ? (r.counts['#'] + r.counts['+']) / r.n : 0);
  return team.n ? [team, ...Object.values(by).sort((a, b) => pos(b) - pos(a) || b.n - a.n)] : [];
}
