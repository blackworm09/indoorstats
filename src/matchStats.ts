import type { GameState, Grade, MatchEvent, Player, Skill, StatEvent } from './types';
import { courtState, pointLog } from './court';
import { setterPositions } from './setterLineup';

export interface SkillLine {
  minus: number;
  zero: number;
  plus: number;
  total: number;
  recycle: number; // attacks only
  value: number | null; // efficiency: (# − −) / total
}

const emptyLine = (): SkillLine => ({ minus: 0, zero: 0, plus: 0, total: 0, recycle: 0, value: null });

function finish(line: SkillLine, skill: Skill): SkillLine {
  line.total = line.minus + line.zero + line.plus;
  if (line.total === 0) { line.value = null; return line; }
  // Assist rate for setters: kills set / attempts set. Everything else: (# − −) / total
  line.value = skill === 'set' ? line.plus / line.total : (line.plus - line.minus) / line.total;
  return line;
}

export interface PlayerStats {
  player: Player;
  serve: SkillLine;
  attack: SkillLine;
  pass: SkillLine;
  set: SkillLine;
}

// Why: A saved rally can support a reception context without observing each touch.
// Refs: IDS-119
export function receptionAttacks(events: MatchEvent[]) {
  const rallies = new Map<string, { pass?: StatEvent; invalid?: boolean; attacked?: boolean }>();
  const result: { attack: StatEvent; pass: StatEvent; index: number }[] = [];
  events.forEach((event, index) => {
    if (!event.rallyId) return;
    const key = `${event.set}:${event.rallyId}`;
    const rally = rallies.get(key) ?? {};
    if (event.kind === 'stat' && event.skill === 'pass') {
      if (rally.pass) rally.invalid = true;
      rally.pass = event;
    } else if (event.kind === 'oppAttack' || (event.kind === 'stat' && event.skill === 'serve')) {
      rally.invalid = true;
    } else if (event.kind === 'stat' && event.skill === 'attack') {
      if (!rally.attacked && !rally.invalid && rally.pass) result.push({ attack: event, pass: rally.pass, index });
      rally.attacked = true;
    }
    if (event.kind === 'point' || (event.kind === 'stat' && event.point)) rally.invalid = true;
    rallies.set(key, rally);
  });
  return result;
}

// Only the saved, nominal setter on the first attack after a #/+ pass receives credit.
// Refs: IDS-119
export function countedSetIds(state: GameState): Set<string> {
  const ok = new Set<string>();
  for (const { attack, pass, index } of receptionAttacks(state.events)) {
    if (!(pass.code === '#' || pass.code === '+' || (!pass.code && pass.grade === 'plus'))) continue;
    const credit = state.events[index - 1];
    if (credit?.kind !== 'stat' || credit.skill !== 'set' || credit.set !== attack.set || credit.rallyId !== attack.rallyId
      || credit.playerId === attack.playerId || credit.grade !== attack.grade
      || (credit.code && attack.code && credit.code !== attack.code)) continue;
    const earlier = state.events[index - 2];
    if (earlier?.kind === 'stat' && earlier.skill === 'set' && earlier.set === attack.set && earlier.rallyId === attack.rallyId) continue;
    const court = courtState(state, attack.set, index);
    const setters = setterPositions(state, court.positions);
    if (setters.length > 1 || (court.hasLineup && !court.positions.includes(credit.playerId))) continue;
    if (setters.length === 1 && court.positions[setters[0] - 1] !== credit.playerId) continue;
    ok.add(credit.id);
  }
  return ok;
}

// set = null means whole match
export function calculateStats(state: GameState, set: number | null) {
  const stats: Record<string, PlayerStats> = {};
  state.players.forEach(p => {
    stats[p.id] = { player: p, serve: emptyLine(), attack: emptyLine(), pass: emptyLine(), set: emptyLine() };
  });
  const team = { serve: emptyLine(), attack: emptyLine(), pass: emptyLine(), set: emptyLine() };
  const opponent = { opp_attack_point: 0, opp_ace: 0, opp_attack_error: 0, opp_serve_error: 0, opp_blocked: 0, own_error: 0, other_us: 0, other_them: 0 };
  const sets = countedSetIds(state);

  state.events.forEach(e => {
    if (set !== null && e.set !== set) return;
    if (e.kind === 'point') {
      if (e.reason && e.reason !== 'other') opponent[e.reason]++;
      else if (e.team === 'own') opponent.other_us++;
      else opponent.other_them++;
      return;
    }
    if (e.kind !== 'stat') return;
    if (e.skill === 'set' && !sets.has(e.id)) return;
    const ps = stats[e.playerId];
    if (!ps) return;
    ps[e.skill][e.grade]++;
    team[e.skill][e.grade]++;
    if (e.recycle) { ps[e.skill].recycle++; team[e.skill].recycle++; }
  });

  const players = Object.values(stats).map(ps => ({
    ...ps,
    serve: finish(ps.serve, 'serve'),
    attack: finish(ps.attack, 'attack'),
    pass: finish(ps.pass, 'pass'),
    set: finish(ps.set, 'set'),
  }));

  return {
    players,
    opponent,
    team: {
      serve: finish(team.serve, 'serve'),
      attack: finish(team.attack, 'attack'),
      pass: finish(team.pass, 'pass'),
      set: finish(team.set, 'set'),
    },
  };
}

// Quick per-player counts for the tracking buttons (whole match)
export function countsByPlayer(events: MatchEvent[]) {
  const map: Record<string, Record<Skill, Record<Grade, number>>> = {};
  events.forEach(e => {
    if (e.kind !== 'stat') return;
    const s = e as StatEvent;
    if (!map[s.playerId]) {
      map[s.playerId] = {
        serve: { minus: 0, zero: 0, plus: 0 },
        attack: { minus: 0, zero: 0, plus: 0 },
        pass: { minus: 0, zero: 0, plus: 0 },
        set: { minus: 0, zero: 0, plus: 0 },
      };
    }
    map[s.playerId][s.skill][s.grade]++;
  });
  return map;
}

// Recycles per player (for the quick-tap button badge)
export function recyclesByPlayer(events: MatchEvent[]) {
  const map: Record<string, number> = {};
  events.forEach(e => { if (e.kind === 'stat' && e.recycle) map[e.playerId] = (map[e.playerId] ?? 0) + 1; });
  return map;
}

export interface RotationRow { rotation: number; won: number; lost: number; soWon: number; soTotal: number; bpWon: number; bpTotal: number }

export function rotationTable(state: GameState, set: number | null): RotationRow[] {
  const rows: RotationRow[] = [1, 2, 3, 4, 5, 6].map(r => ({ rotation: r, won: 0, lost: 0, soWon: 0, soTotal: 0, bpWon: 0, bpTotal: 0 }));
  pointLog(state).forEach(pt => {
    if (set !== null && pt.set !== set) return;
    if (!pt.rotation) return;
    const row = rows[pt.rotation - 1];
    if (pt.winner === 'own') row.won++; else row.lost++;
    if (pt.serving === 'opponent') { row.soTotal++; if (pt.winner === 'own') row.soWon++; }
    if (pt.serving === 'own') { row.bpTotal++; if (pt.winner === 'own') row.bpWon++; }
  });
  return rows;
}

// Per player, per court position: efficiency lines for one skill
export function statsByPosition(state: GameState, playerId: string, set: number | null) {
  const out: Record<number, Record<Skill, SkillLine>> = {};
  state.events.forEach(e => {
    if (e.kind !== 'stat' || e.playerId !== playerId || !e.pos) return;
    if (set !== null && e.set !== set) return;
    if (!out[e.pos]) out[e.pos] = { serve: emptyLine(), attack: emptyLine(), pass: emptyLine(), set: emptyLine() };
    const line = out[e.pos][e.skill];
    line[e.grade]++;
    if (e.recycle) line.recycle++;
  });
  Object.values(out).forEach(bySkill => (Object.keys(bySkill) as Skill[]).forEach(k => finish(bySkill[k], k)));
  return out;
}
