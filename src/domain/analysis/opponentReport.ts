import { oppCourt } from '../lineup/opponentCourt';
import { quickPoints } from './quickAnalysis';
import type { GameState } from '../../contracts/match';
import type { MatchEvent, OppAttackEvent } from '../../contracts/events';
import type { OppCat } from '../../contracts/lineup';
import { passScale, type Share } from './firstBall';
import { mostFrequent } from './setDistribution';

interface OpponentAttackLine {
  total: number;
  kills: number;
  errors: number;
  blocked: number;
}
type AttackSituation = 'in' | 'out' | 'transition';
interface OpponentAttackRow extends OpponentAttackLine {
  id: string; // jersey number, '' = attacker not tapped
  cat: OppCat | null; // where she attacked most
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
  const cats = new Map<string, OppCat[]>();
  for (const event of state.events) {
    if (event.kind !== 'oppAttack' || (set !== null && event.set !== set)) continue;
    const id = jersey(event.num);
    let row = rows.get(id);
    if (!row)
      rows.set(id, (row = { id, ...line(), cat: null, situations: { in: line(), out: line(), transition: line() } }));
    if (event.cat) cats.set(id, [...(cats.get(id) ?? []), event.cat]);
    add(row, event);
    add(row.situations[situationOf(event)], event);
  }
  return [...rows.values()]
    .map((row) => ({ ...row, cat: mostFrequent(cats.get(row.id) ?? []) }))
    .sort((a, b) => Number(!a.id) - Number(!b.id) || b.total - a.total);
}

/** Jersey number → her attacks in their rotations 1 to 6. Attacks without a known rotation are left out. */
export function opponentAttackByRotation(state: GameState, set: number | null): Map<string, OpponentAttackLine[]> {
  const rows = new Map<string, OpponentAttackLine[]>();
  for (const event of state.events) {
    if (event.kind !== 'oppAttack' || !event.rot || (set !== null && event.set !== set)) continue;
    const id = jersey(event.num);
    const lines = rows.get(id) ?? [1, 2, 3, 4, 5, 6].map(line);
    rows.set(id, lines);
    add(lines[event.rot - 1], event);
  }
  return rows;
}

interface OpponentServeRow {
  id: string; // jersey number, '' = server unknown
  total: number;
  aces: number;
  errors: number;
}

type ServeResult = 'ace' | 'error' | 'play';
const serveResult = (event: MatchEvent): ServeResult | null => {
  if (event.kind === 'point') return event.reason === 'opp_serve_error' ? 'error' : null;
  if (event.kind !== 'stat' || event.skill !== 'pass') return null;
  return passScale(event) === '=' ? 'ace' : 'play';
};

const jersey = (number: string | undefined) => (number?.trim() === '?' ? '' : (number?.trim() ?? ''));

/** Why: their server is not stored. She is the player on P1 of the replayed court when the rally started. */
export const serverAt = (state: GameState, set: number, index: number) => {
  const court = oppCourt(state, set, index);
  return court.has ? jersey(court.nums[court.posSlot[0]]) : '';
};

export function opponentServeRows(state: GameState, set: number | null): OpponentServeRow[] {
  const rows = new Map<string, OpponentServeRow>();
  const seen = new Set<string>();
  state.events.forEach((event, index) => {
    const result = set === null || event.set === set ? serveResult(event) : null;
    const rally = `${event.set}:${event.rallyId ?? event.id}`;
    if (!result || seen.has(rally)) return;
    seen.add(rally);
    const id = serverAt(state, event.set, index);
    const row = rows.get(id) ?? { id, total: 0, aces: 0, errors: 0 };
    rows.set(id, row);
    row.total++;
    if (result === 'ace') row.aces++;
    if (result === 'error') row.errors++;
  });
  return [...rows.values()].sort((a, b) => Number(!a.id) - Number(!b.id) || b.total - a.total);
}

interface OpponentRotationRow {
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

interface ServerPressure {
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
