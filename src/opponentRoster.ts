import type { OppCourt } from './opp';
import { compareJerseys, validateRoster } from './roster';
import { MatchEvent, OppLibero, OppLineup, OpponentRosterPlayer, OppRole, Role, ROLES } from './types';

const courtRole: Record<Exclude<Role, 'libero'>, OppRole> = {
  setter: 'S', outside: 'OH', middle: 'MB', opposite: 'OPP',
};

export function opponentCourtRole(player: OpponentRosterPlayer): OppRole | undefined {
  return player.role === 'libero' ? undefined : courtRole[player.role];
}

export function validOpponentRoster(roster: OpponentRosterPlayer[]): boolean {
  return validateRoster(roster).valid && new Set(roster.map(p => p.id)).size === roster.length
    && roster.every(p => ROLES.includes(p.role))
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
