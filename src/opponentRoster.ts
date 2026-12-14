import type { OppCourt } from './opp';
import type { OppLineupDraft } from './resumeContext';
import { compareJerseys, validateRoster, validRosterIdentities } from './roster';
import { MatchEvent, OPP_DEFAULT_ROLES, OppLibero, OppLineup, OpponentRosterPlayer, OppRole, Role } from './types';

const courtRole: Record<Exclude<Role, 'libero'>, OppRole> = {
  setter: 'S', outside: 'OH', middle: 'MB', opposite: 'OPP',
};

export function opponentCourtRole(player: OpponentRosterPlayer): OppRole | undefined {
  return player.role === 'libero' ? undefined : courtRole[player.role];
}

// IDS-134 R5: 5–1 labels are relative to the single, actually occupied setter slot.
export function opponentStartingOrdinals(lineup: OppLineup): (1 | 2 | undefined)[] {
  const occupied = (number: string) => !!number?.trim() && number.trim() !== '?';
  const setters = lineup.roles.flatMap((role, slot) => role === 'S' && occupied(lineup.nums[slot]) ? [slot] : []);
  const order = [undefined, 1, 2, undefined, 2, 1] as const;
  return lineup.roles.map((role, slot) => {
    if (setters.length !== 1 || !occupied(lineup.nums[slot])) return undefined;
    const offset = (slot - setters[0] + 6) % 6;
    return role === OPP_DEFAULT_ROLES[offset] ? order[offset] : undefined;
  });
}

export function validOpponentRoster(roster: OpponentRosterPlayer[]): boolean {
  return validateRoster(roster).valid && validRosterIdentities(roster)
    && roster.filter(p => opponentCourtRole(p) !== undefined).length >= 6;
}

export function validOpponentLibero(libero: OppLibero, roster: OpponentRosterPlayer[]): boolean {
  if (libero.mode === 'none') return true;
  const has = (number: string) => roster.some(p => p.number === number && p.role === 'libero');
  return has(libero.rec) && (libero.mode === 'one' || (has(libero.def) && libero.rec !== libero.def))
    && libero.replaces.length <= 2 && new Set(libero.replaces).size === libero.replaces.length
    && libero.replaces.every(slot => Number.isInteger(slot) && slot >= 0 && slot < 6);
}

export function validOpponentLineup(lineup: OppLineup, roster: OpponentRosterPlayer[]): boolean {
  return lineup.nums.length === 6 && lineup.roles.length === 6 && new Set(lineup.nums).size === 6
    && lineup.nums.every((num, slot) => !!num && roster.some(p => p.number === num && opponentCourtRole(p) === lineup.roles[slot]))
    && validOpponentLibero(lineup.libero, roster);
}

export function usableOpponentLineup(lineup: OppLineup, roster: OpponentRosterPlayer[]): OppLineup {
  const selected = new Set<string>();
  const nums = lineup.nums.map((number, slot) => {
    if (!number || selected.has(number)
      || !roster.some(p => p.number === number && opponentCourtRole(p) === lineup.roles[slot])) return '';
    selected.add(number);
    return number;
  });
  const libero = validOpponentLibero(lineup.libero, roster)
    ? lineup.libero : { mode: 'none' as const, rec: '', def: '', replaces: lineup.libero.replaces };
  return { ...lineup, nums, libero };
}

function retainedPlayer(number: string, matchesRole: (p: OpponentRosterPlayer) => boolean,
  before: readonly OpponentRosterPlayer[], after: readonly OpponentRosterPlayer[]): boolean {
  if (!number) return false;
  const previous = before.filter(p => p.number === number && matchesRole(p));
  return previous.length === 1 && after.some(p => p.id === previous[0].id && p.number === number && matchesRole(p));
}

// IDS-134 R2: remove stale references without attaching a saved number to another player.
export function reconcileOpponentDraft(lineup: OppLineup, before: OpponentRosterPlayer[], after: OpponentRosterPlayer[]): OppLineup {
  const retained = (number: string, matchesRole: (p: OpponentRosterPlayer) => boolean) => retainedPlayer(number, matchesRole, before, after);
  const nums = lineup.nums.map((number, slot) =>
    retained(number, p => opponentCourtRole(p) === lineup.roles[slot]) ? number : '');
  const libero = lineup.libero;
  let rec = retained(libero.rec, p => p.role === 'libero') ? libero.rec : '';
  let def = retained(libero.def, p => p.role === 'libero') ? libero.def : '';
  let mode = libero.mode;
  if ((libero.rec && !rec) || (libero.def && !def)) {
    mode = rec || def ? 'one' : 'none';
    rec = rec || def;
    def = '';
  }
  return { ...lineup, nums, libero: { ...libero, mode, rec, def } };
}

// IDS-146 B01: preserve draft input and reopen a position only if the previous selection was complete.
export function updateOpponentEditor(editor: OppLineupDraft, lineup: OppLineup,
  before: readonly OpponentRosterPlayer[], after: readonly OpponentRosterPlayer[]): OppLineupDraft {
  const removed = lineup.nums.findIndex((number, slot) => !number && !!editor.lineup.nums[slot]);
  const pending = editor.pending && retainedPlayer(editor.pending, p => p.role === 'libero', before, after)
    ? editor.pending : null;
  return { ...editor, lineup, pending, slot: editor.slot ?? (removed >= 0 ? removed : null) };
}

export function opponentBank(court: OppCourt, roster: OpponentRosterPlayer[], slot: number): OpponentRosterPlayer[] {
  if (!court.has || !court.nums[slot] || !court.posSlot.includes(slot)) return [];
  return roster.filter(p => opponentCourtRole(p)
    && !court.nums.includes(p.number) && p.number !== court.liberoNum)
    .sort((a, b) => Number(opponentCourtRole(b) === court.roles[slot]) - Number(opponentCourtRole(a) === court.roles[slot])
      || compareJerseys(a.number, b.number));
}

export function opponentLiberoSwap(court: OppCourt, player: OpponentRosterPlayer): OppLibero | null {
  if (!court.has || court.liberoPos === null || court.libero.mode === 'none' || player.role !== 'libero'
    || player.number === court.liberoNum || court.nums.includes(player.number)) return null;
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
  if (event.kind === 'oppSub') return !event.fix
    && opponentBank(court, roster, event.slot).some(p => p.number === event.num && opponentCourtRole(p) === event.role);
  if (event.kind === 'oppLibero') return validOpponentLibero(event.libero, roster);
  return true;
}

// IDS-146 RV-B05: move or swap a known opponent starter.
// A libero replacement follows the affected player's position.
export function placeOpponentStarter(
  lineup: OppLineup,
  slot: number,
  number: string,
  role: OppRole,
): OppLineup | null {
  if (!Number.isInteger(slot) || slot < 0 || slot >= 6
    || !number || number === '?'
    || lineup.nums.length !== 6 || lineup.roles.length !== 6
    || lineup.nums.filter(n => n === number).length > 1) return null;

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
        replaces: libero.replaces.map(s =>
          s === existing ? slot : s === slot ? existing : s),
      };
    }
  }

  nums[slot] = number;
  roles[slot] = role;

  return { ...lineup, nums, roles, libero };
}
