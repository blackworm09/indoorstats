import type { OppCourt } from '../lineup/opponentCourt';
import { substitutionRule, subStatusOf, type SubMove } from '../lineup/substitutions';
import { compareJerseys, validateRoster, validRosterIdentities } from './roster';
import { type GameState } from '../../contracts/match';
import { type OppLineupDraft } from '../../contracts/resume';
import { MatchEvent, type PendingRally } from '../../contracts/events';
import { OPP_DEFAULT_ROLES, OppLibero, OppLineup, OpponentRosterPlayer, OppRole, Role } from '../../contracts/lineup';

const courtRole: Record<Exclude<Role, 'libero'>, OppRole> = {
  setter: 'S',
  outside: 'OH',
  middle: 'MB',
  opposite: 'OPP',
};

export function opponentCourtRole(player: OpponentRosterPlayer): OppRole | undefined {
  return player.role === 'libero' ? undefined : courtRole[player.role];
}

// IDS-134 R5: 5–1 labels are relative to the single, actually occupied setter slot.
export function opponentStartingOrdinals(lineup: OppLineup): (1 | 2 | undefined)[] {
  const occupied = (number: string) => !!number?.trim() && number.trim() !== '?';
  const setters = lineup.roles.flatMap((role, slot) => (role === 'S' && occupied(lineup.nums[slot]) ? [slot] : []));
  const order = [undefined, 1, 2, undefined, 2, 1] as const;
  return lineup.roles.map((role, slot) => {
    if (setters.length !== 1 || !occupied(lineup.nums[slot])) return undefined;
    const offset = (slot - setters[0] + 6) % 6;
    return role === OPP_DEFAULT_ROLES[offset] ? order[offset] : undefined;
  });
}

export function validOpponentRoster(roster: OpponentRosterPlayer[]): boolean {
  return (
    validateRoster(roster).valid &&
    validRosterIdentities(roster) &&
    roster.filter((p) => opponentCourtRole(p) !== undefined).length >= 6
  );
}

export function validOpponentLibero(libero: OppLibero, roster: OpponentRosterPlayer[]): boolean {
  if (libero.mode === 'none') return true;
  const has = (number: string) => roster.some((p) => p.number === number && p.role === 'libero');
  return (
    has(libero.rec) &&
    (libero.mode === 'one' || (has(libero.def) && libero.rec !== libero.def)) &&
    libero.replaces.length <= 2 &&
    new Set(libero.replaces).size === libero.replaces.length &&
    libero.replaces.every((slot) => Number.isInteger(slot) && slot >= 0 && slot < 6)
  );
}

export function validOpponentLineup(lineup: OppLineup, roster: OpponentRosterPlayer[]): boolean {
  return (
    lineup.nums.length === 6 &&
    lineup.roles.length === 6 &&
    new Set(lineup.nums).size === 6 &&
    lineup.nums.every(
      (num, slot) => !!num && roster.some((p) => p.number === num && opponentCourtRole(p) === lineup.roles[slot]),
    ) &&
    validOpponentLibero(lineup.libero, roster)
  );
}

export function usableOpponentLineup(lineup: OppLineup, roster: OpponentRosterPlayer[]): OppLineup {
  const selected = new Set<string>();
  const nums = lineup.nums.map((number, slot) => {
    if (
      !number ||
      selected.has(number) ||
      !roster.some((p) => p.number === number && opponentCourtRole(p) === lineup.roles[slot])
    )
      return '';
    selected.add(number);
    return number;
  });
  const libero = validOpponentLibero(lineup.libero, roster)
    ? lineup.libero
    : { mode: 'none' as const, rec: '', def: '', replaces: lineup.libero.replaces };
  return { ...lineup, nums, libero };
}

function retainedPlayer(
  number: string,
  matchesRole: (p: OpponentRosterPlayer) => boolean,
  before: readonly OpponentRosterPlayer[],
  after: readonly OpponentRosterPlayer[],
): boolean {
  if (!number) return false;
  const previous = before.filter((p) => p.number === number && matchesRole(p));
  return previous.length === 1 && after.some((p) => p.id === previous[0].id && p.number === number && matchesRole(p));
}

// IDS-134 R2: remove stale references without attaching a saved number to another player.
export function reconcileOpponentDraft(
  lineup: OppLineup,
  before: OpponentRosterPlayer[],
  after: OpponentRosterPlayer[],
): OppLineup {
  const retained = (number: string, matchesRole: (p: OpponentRosterPlayer) => boolean) =>
    retainedPlayer(number, matchesRole, before, after);
  const nums = lineup.nums.map((number, slot) =>
    retained(number, (p) => opponentCourtRole(p) === lineup.roles[slot]) ? number : '',
  );
  const libero = lineup.libero;
  let rec = retained(libero.rec, (p) => p.role === 'libero') ? libero.rec : '';
  let def = retained(libero.def, (p) => p.role === 'libero') ? libero.def : '';
  let mode = libero.mode;
  if ((libero.rec && !rec) || (libero.def && !def)) {
    mode = rec || def ? 'one' : 'none';
    rec = rec || def;
    def = '';
  }
  return { ...lineup, nums, libero: { ...libero, mode, rec, def } };
}

// IDS-146 B01: preserve draft input and reopen a position only if the previous selection was complete.
export function updateOpponentEditor(
  editor: OppLineupDraft,
  lineup: OppLineup,
  before: readonly OpponentRosterPlayer[],
  after: readonly OpponentRosterPlayer[],
): OppLineupDraft {
  const removed = lineup.nums.findIndex((number, slot) => !number && !!editor.lineup.nums[slot]);
  const pending =
    editor.pending && retainedPlayer(editor.pending, (p) => p.role === 'libero', before, after) ? editor.pending : null;
  return { ...editor, lineup, pending, slot: editor.slot ?? (removed >= 0 ? removed : null) };
}

/** Why this opponent cannot be deleted or move between court and libero right now, if so. */
export function opponentNeeded(court: OppCourt, number: string): string | null {
  const libero =
    court.libero.mode === 'none' ? [] : [court.libero.rec, court.libero.mode === 'two' ? court.libero.def : ''];
  return court.has && number && [...court.nums, ...libero].includes(number)
    ? 'She is on court or set as libero. Change that first.'
    : null;
}

// Roster correction during a match. Everything about a player can be changed, also after she has played.
// Opponent events store jersey numbers, so a new number or role is carried over to what is already recorded.
export function correctOpponentRoster(
  state: GameState,
  next: readonly OpponentRosterPlayer[],
  court: OppCourt,
): GameState | null {
  if (!state.oppRoster?.length) return null;
  const roster = next.map((p) => ({ id: p.id, name: p.name.trim(), number: p.number.trim(), role: p.role }));
  if (!validOpponentRoster(roster)) return null;
  const now = new Map(roster.map((p) => [p.id, p]));
  const numbers = new Map<string, string>();
  const roles = new Map<string, OppRole>(); // by old number, only between court roles
  for (const p of state.oppRoster) {
    const updated = now.get(p.id);
    if ((!updated || (updated.role === 'libero') !== (p.role === 'libero')) && opponentNeeded(court, p.number))
      return null;
    if (!updated) continue;
    if (updated.number !== p.number) numbers.set(p.number, updated.number);
    const role = opponentCourtRole(updated);
    if (role && p.role !== 'libero' && updated.role !== p.role) roles.set(p.number, role);
  }
  if (!numbers.size && !roles.size) return { ...state, oppRoster: roster };
  // All numbers at once, so two players can also trade theirs.
  const num = (n: string) => numbers.get(n) ?? n;
  const libero = (l: OppLibero): OppLibero => ({ ...l, rec: num(l.rec), def: num(l.def) });
  const fix = <E extends MatchEvent>(e: E): E =>
    mapOpponentEventIdentity(e, num, (n, current) => roles.get(n) ?? current);
  const pending = (p: PendingRally): PendingRally => ({ ...p, actions: p.actions.map(fix) });
  return {
    ...state,
    oppRoster: roster,
    events: state.events.map(fix),
    oppLineups: Object.fromEntries(
      Object.entries(state.oppLineups ?? {}).map(([set, l]) => [
        set,
        {
          ...l,
          nums: l.nums.map(num),
          roles: l.roles.map((role, slot) => roles.get(l.nums[slot]) ?? role),
          libero: libero(l.libero),
        },
      ]),
    ),
    pending: state.pending && pending(state.pending),
    ...(state.lastRally ? { lastRally: { ...state.lastRally, pending: pending(state.lastRally.pending) } } : {}),
  };
}

export function opponentBank(court: OppCourt, roster: OpponentRosterPlayer[], slot: number): OpponentRosterPlayer[] {
  if (!court.has || !court.nums[slot] || !court.posSlot.includes(slot)) return [];
  return roster
    .filter((p) => opponentCourtRole(p) && !court.nums.includes(p.number) && p.number !== court.liberoNum)
    .sort(
      (a, b) =>
        Number(opponentCourtRole(b) === court.roles[slot]) - Number(opponentCourtRole(a) === court.roles[slot]) ||
        compareJerseys(a.number, b.number),
    );
}

/** Who may come in for this slot, with the same substitution rules as for our team. Needs the set from its start. */
export function legalOpponentSubs(
  state: GameState,
  set: number,
  court: OppCourt,
  slot: number,
): { players: OpponentRosterPlayer[]; returning: string | null } {
  const roster = state.oppRoster ?? [];
  const bank = opponentBank(court, roster, slot);
  const lineup = state.oppLineups?.[set];
  if (lineup?.capture?.kind !== 'start') return { players: bank, returning: null };
  const nums = [...lineup.nums];
  const moves: SubMove[] = [];
  for (const e of state.events) {
    if (e.kind !== 'oppSub' || e.set !== set) continue;
    moves.push({ outId: nums[e.slot], inId: e.num, fix: e.fix });
    nums[e.slot] = e.num;
  }
  const status = subStatusOf(lineup.nums, moves);
  const rule = substitutionRule(status, court.nums[slot]);
  if (rule.kind === 'return') {
    const players = bank.filter((p) => p.number === rule.key);
    return { players, returning: players[0]?.id ?? null };
  }
  return { players: rule.kind === 'blocked' ? [] : bank.filter((p) => !status[p.number]), returning: null };
}

export function opponentLiberoSwap(court: OppCourt, player: OpponentRosterPlayer): OppLibero | null {
  if (
    !court.has ||
    court.liberoPos === null ||
    court.libero.mode === 'none' ||
    player.role !== 'libero' ||
    player.number === court.liberoNum ||
    court.nums.includes(player.number)
  )
    return null;
  const current = court.libero;
  const active = current.mode === 'two' && court.serving === 'opponent' ? 'def' : 'rec';
  const other = active === 'rec' ? 'def' : 'rec';
  if (current.mode === 'two' && player.number === current[other]) {
    return { ...current, rec: current.def, def: current.rec };
  }
  return { ...current, [active]: player.number };
}

// IDS-8 OR05?07: new roster-backed changes preserve recorded identities and event formats.
export function validOpponentRosterEvent(court: OppCourt, roster: OpponentRosterPlayer[], event: MatchEvent): boolean {
  if (event.kind === 'oppSub')
    return (
      !event.fix &&
      opponentBank(court, roster, event.slot).some((p) => p.number === event.num && opponentCourtRole(p) === event.role)
    );
  if (event.kind === 'oppLibero') return validOpponentLibero(event.libero, roster);
  return true;
}

// IDS-146 RV-B05: move or swap a known opponent starter.
// A libero replacement follows the affected player's position.
export function placeOpponentStarter(lineup: OppLineup, slot: number, number: string, role: OppRole): OppLineup | null {
  if (
    !Number.isInteger(slot) ||
    slot < 0 ||
    slot >= 6 ||
    !number ||
    number === '?' ||
    lineup.nums.length !== 6 ||
    lineup.roles.length !== 6 ||
    lineup.nums.filter((n) => n === number).length > 1
  )
    return null;

  const nums = [...lineup.nums];
  const roles = [...lineup.roles];
  const existing = nums.indexOf(number);
  let libero = lineup.libero;

  if (existing >= 0 && existing !== slot) {
    nums[existing] = nums[slot];
    roles[existing] = roles[slot];

    if (libero.mode !== 'none') {
      libero = {
        ...libero,
        replaces: libero.replaces.map((s) => (s === existing ? slot : s === slot ? existing : s)),
      };
    }
  }

  nums[slot] = number;
  roles[slot] = role;

  return { ...lineup, nums, roles, libero };
}

export const defaultOppReplaces = (roles: OppRole[]) => {
  const middles = roles
    .map((r, i) => (r === 'MB' ? i : -1))
    .filter((i) => i >= 0)
    .slice(0, 2);
  return middles.length ? middles : [2, 5];
};

/** Prepare the next opponent lineup and editor position without changing the existing draft. */
export function prepareOpponentStarterSelection(
  lineup: OppLineup,
  slot: number | null,
  number: string,
  role: OppRole,
  allowStarterSwap: boolean,
  reapplyDefaults: boolean,
) {
  if (slot === null) return null;
  const next = allowStarterSwap
    ? placeOpponentStarter(lineup, slot, number, role)
    : {
        ...lineup,
        nums: lineup.nums.map((n, i) => (i === slot ? number : n)),
        roles: lineup.roles.map((r, i) => (i === slot ? role : r)),
      };
  if (!next) return null;
  const restoredReplacements = reapplyDefaults && next.nums.every(Boolean);
  const updated = restoredReplacements
    ? { ...next, libero: { ...next.libero, replaces: defaultOppReplaces(next.roles) } }
    : next;
  let nextSlot: number | null = null;
  for (let k = 1; k <= 6; k++) {
    const i = (slot + k) % 6;
    if (!next.nums[i]) {
      nextSlot = i;
      break;
    }
  }
  return { lineup: updated, nextSlot, restoredReplacements };
}

/** Rewrite the stored opponent identity fields without changing unrelated event data. */
export function mapOpponentEventIdentity<E extends MatchEvent>(
  event: E,
  number: (value: string) => string,
  role: (number: string, current: OppRole) => OppRole,
): E {
  switch (event.kind) {
    case 'oppAttack':
      return { ...event, num: number(event.num) };
    case 'oppSub':
      return { ...event, num: number(event.num), role: role(event.num, event.role) };
    case 'oppLibero':
      return { ...event, libero: { ...event.libero, rec: number(event.libero.rec), def: number(event.libero.def) } };
    case 'point':
      return event.oppNum === undefined ? event : { ...event, oppNum: number(event.oppNum) };
    case 'stat':
      return event.oppPassNum === undefined ? event : { ...event, oppPassNum: number(event.oppPassNum) };
    default:
      return event;
  }
}
