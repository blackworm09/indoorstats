import { oppCourt } from '../../opp';
import { quickPoints } from '../../quickAnalysis';
import type { GameState, OppAttackEvent, StatEvent } from '../../types';
import type { Share } from './firstBall';

export interface OpponentAttackLine {
  total: number;
  kills: number;
  errors: number;
  blocked: number;
}
export type AttackSituation = 'in' | 'out' | 'transition';
export interface OpponentAttackRow extends OpponentAttackLine {
  id: string; // jersey number, '' = attacker not tapped
  situations: Record<AttackSituation, OpponentAttackLine>;
}

const line = (): OpponentAttackLine => ({ total: 0, kills: 0, errors: 0, blocked: 0 });
const add = (target: OpponentAttackLine, event: OppAttackEvent) => {
  target.total++;
  if (event.code === 'kill') target.kills++;
  if (event.code === 'err') target.errors++;
  if (event.code === 'blk') target.blocked++;
};
const situationOf = ({ pass }: OppAttackEvent): AttackSituation =>
  pass === '#' || pass === '+' ? 'in' : pass === '!' || pass === '-' ? 'out' : 'transition';

/** Same situations as for our attack: in system after # +, out after ! −, everything else transition. */
export function opponentAttackRows(state: GameState, set: number | null): OpponentAttackRow[] {
  const rows = new Map<string, OpponentAttackRow>();
  for (const event of state.events) {
    if (event.kind !== 'oppAttack' || (set !== null && event.set !== set)) continue;
    const id = event.num.trim() === '?' ? '' : event.num.trim();
    let row = rows.get(id);
    if (!row) rows.set(id, (row = { id, ...line(), situations: { in: line(), out: line(), transition: line() } }));
    add(row, event);
    add(row.situations[situationOf(event)], event);
  }
  return [...rows.values()].sort((a, b) => Number(!a.id) - Number(!b.id) || b.total - a.total);
}

export interface OpponentServeRow {
  id: string; // jersey number, '' = server unknown
  total: number;
  aces: number;
  errors: number;
}

/** Why: their server is not stored. She is the player on P1 of the replayed court when the rally started. */
export function opponentServeRows(state: GameState, set: number | null): OpponentServeRow[] {
  const rows = new Map<string, OpponentServeRow>();
  const seen = new Set<string>();
  state.events.forEach((event, index) => {
    if (set !== null && event.set !== set) return;
    const received = event.kind === 'stat' && event.skill === 'pass';
    const error = event.kind === 'point' && event.reason === 'opp_serve_error';
    if (!received && !error) return;
    if (event.rallyId) {
      const key = `${event.set}:${event.rallyId}`;
      if (seen.has(key)) return;
      seen.add(key);
    }
    const court = oppCourt(state, event.set, index);
    const number = court.has ? (court.nums[court.posSlot[0]] ?? '').trim() : '';
    const id = number === '?' ? '' : number;
    let row = rows.get(id);
    if (!row) rows.set(id, (row = { id, total: 0, aces: 0, errors: 0 }));
    row.total++;
    if (error) row.errors++;
    else if (isAce(event as StatEvent)) row.aces++;
  });
  return [...rows.values()].sort((a, b) => Number(!a.id) - Number(!b.id) || b.total - a.total);
}
const isAce = (pass: StatEvent) => (pass.code ? pass.code === '=' : pass.grade === 'minus');

export interface OpponentRotationRow {
  rotation: number;
  sideOut: Share;
  breakPoint: Share;
}

/** Their side-out is our lost break rally and the other way round. Rallies without a known rotation are left out. */
export function opponentRotationRows(state: GameState, set: number | null): OpponentRotationRow[] {
  const rows = [1, 2, 3, 4, 5, 6].map((rotation) => ({
    rotation,
    sideOut: { won: 0, total: 0 },
    breakPoint: { won: 0, total: 0 },
  }));
  for (const own of quickPoints(state, set).rotations) {
    for (const [phase, target] of [
      ['bp', 'sideOut'],
      ['so', 'breakPoint'],
    ] as const) {
      own[phase].opponents.forEach((tally, rotation) => {
        if (rotation === null) return;
        rows[rotation - 1][target].total += tally.total;
        rows[rotation - 1][target].won += tally.total - tally.won;
      });
    }
  }
  return rows;
}

export interface ServerPressure {
  id: string;
  serves: number; // in play, aces included
  positive: number; // their # and + passes
}

/** How well they pass against each of our servers. Our serve errors are not a pass. */
export function pressureByServer(state: GameState, set: number | null): ServerPressure[] {
  const rows = new Map<string, ServerPressure>();
  for (const event of state.events) {
    if (event.kind !== 'stat' || event.skill !== 'serve' || (set !== null && event.set !== set)) continue;
    const ace = event.code ? event.code === '#' : event.grade === 'plus';
    if (!event.oppPass && !ace) continue; // serve error, or an older serve without their pass
    let row = rows.get(event.playerId);
    if (!row) rows.set(event.playerId, (row = { id: event.playerId, serves: 0, positive: 0 }));
    row.serves++;
    if (event.oppPass === '#' || event.oppPass === '+') row.positive++;
  }
  return [...rows.values()].sort((a, b) => b.serves - a.serves);
}
