import { attackBreakdown, passRows, serveRows, setterRows, winLoss } from '../../analysis';
import { currentSetNumber } from '../../scoring';
import { opponentAttackRows, pressureByServer } from '../../domain/analysis/opponentReport';
import {
  hitterShares,
  nextSetHint,
  opponentFirstBallSets,
  type HitterShare,
  type SetHint,
} from '../../domain/analysis/setDistribution';
import { oppActive, oppCourt, oppPassRows } from '../../opp';
import { pointDistribution } from '../../pointDistribution';
import { quickPoints } from '../../quickAnalysis';
import { ROLE_SHORT, type GameState, type OppCat } from '../../types';
import { playerLabel } from '../../utils';

export interface Bar {
  id: string;
  name: string;
  role: string | null;
  value: number | null;
  sample: number;
}

const MIN_SAMPLE = 5;
export const lowSample = (sample: number) => sample < MIN_SAMPLE;
const ratio = (part: number, total: number) => (total ? part / total : null);
/** A pipe is an outside attacking from the back row. */
export const catRole = (cat: OppCat | null) => (cat === 'PIPE' ? 'OH' : cat);

/** Who a player is on a row: her name, or her number without one. */
function playerOf(state: GameState, id: string) {
  const index = state.players.findIndex((player) => player.id === id);
  const player = state.players[index];
  return player
    ? { name: player.name.trim() || playerLabel(player, index), role: ROLE_SHORT[player.role] }
    : { name: '?', role: null };
}

function hitting(state: GameState, set: number | null): Bar[] {
  return attackBreakdown(state, set)
    .filter((row) => row.id !== 'team')
    .map(({ id, line }) => ({ id, ...playerOf(state, id), value: line.eff, sample: line.att }));
}

function reception(state: GameState, set: number | null) {
  const [team, ...rows] = passRows(state, set);
  return {
    positive: team ? ratio(team.counts['#'] + team.counts['+'], team.n) : null,
    perfect: team ? ratio(team.counts['#'], team.n) : null,
    rows: rows.map((row): Bar => ({
      id: row.id,
      ...playerOf(state, row.id),
      value: ratio(row.counts['#'] + row.counts['+'], row.n),
      sample: row.n,
    })),
  };
}

/** Whom to serve: their weakest passer first. Without tapped passers it shows our servers instead. */
function serving(state: GameState, set: number | null) {
  const [team, ...passers] = oppPassRows(state, set, null);
  const own = serveRows(state, set)[0];
  const byPasser = passers
    .map((row): Bar => ({
      id: row.id,
      name: row.id,
      role: null,
      value: ratio(row.counts['#'] + row.counts['+'], row.n),
      sample: row.n,
    }))
    .sort(
      (a, b) =>
        Number(lowSample(a.sample)) - Number(lowSample(b.sample)) ||
        (a.value ?? 0) - (b.value ?? 0) ||
        b.sample - a.sample,
    );
  const byServer = pressureByServer(state, set).map((row): Bar => ({
    id: row.id,
    ...playerOf(state, row.id),
    value: ratio(row.positive, row.serves),
    sample: row.serves,
  }));
  return {
    positive: team ? ratio(team.counts['#'] + team.counts['+'], team.n) : null,
    aces: own?.counts['#'] ?? 0,
    errors: own?.counts['='] ?? 0,
    their: byPasser.length > 0,
    rows: byPasser.length ? byPasser : byServer,
  };
}

interface SetterView {
  live: boolean;
  good: SetHint | null;
  ok: SetHint | null;
  shares: HitterShare[];
}

/** Always the whole match: one set gives too few sets per rotation. The rotation hint needs a set in progress. */
export function setterView(state: GameState, live: boolean): SetterView {
  const sets = opponentFirstBallSets(state, null);
  const set = currentSetNumber(state);
  const court = live && oppActive(state, set) ? oppCourt(state, set) : null;
  // Whoever sits out for their libero cannot attack right now.
  const onCourt = court?.has
    ? court.posSlot
        .filter((slot) => court.liberoPos === null || slot !== court.covered)
        .map((slot) => court.nums[slot].trim())
    : null;
  return {
    live: !!court?.has,
    good: court?.has ? nextSetHint(sets, 'good', court.rotation, onCourt) : null,
    ok: nextSetHint(sets, 'ok', null, onCourt),
    shares: hitterShares(sets, 'good'),
  };
}

const POSITIONS = ['OH', 'MB', 'OPP'] as const;
function byPosition(state: GameState, set: number | null) {
  const own = attackBreakdown(state, set).filter((row) => row.id !== 'team');
  const theirs = state.events.filter((event) => event.kind === 'oppAttack' && (set === null || event.set === set));
  const line = (parts: { kills: number; neg: number; total: number }) => ratio(parts.kills - parts.neg, parts.total);
  return POSITIONS.map((position) => {
    const mine = own.filter((row) => playerOf(state, row.id).role === position);
    const their = theirs.filter((event) => event.kind === 'oppAttack' && catRole(event.cat) === position);
    const code = (...codes: string[]) => their.filter((e) => e.kind === 'oppAttack' && codes.includes(e.code)).length;
    return {
      position,
      own: line({
        kills: mine.reduce((n, row) => n + row.line.kills, 0),
        neg: mine.reduce((n, row) => n + row.line.neg, 0),
        total: mine.reduce((n, row) => n + row.line.att, 0),
      }),
      opponent: line({ kills: code('kill'), neg: code('err', 'blk'), total: their.length }),
    };
  });
}

export const isScouted = (state: GameState) =>
  !!state.oppScout || state.events.some((event) => event.kind === 'oppAttack' && !!event.num.trim());

/** Everything Quick shows. Existing statistics stay the only source of their numbers. */
export function quickData(state: GameState, set: number | null, live: boolean) {
  const points = quickPoints(state, set);
  const attacks = attackBreakdown(state, set);
  return {
    scouted: isScouted(state),
    hitting: hitting(state, set),
    serving: serving(state, set),
    reception: reception(state, set),
    setter: setterView(state, live),
    rotations: [...points.rotations].sort((a, b) => a.rotation - b.rotation),
    phases: points.phaseTotals,
    attack: attacks[0]?.line,
    attacks,
    passes: passRows(state, set),
    serves: serveRows(state, set),
    setters: setterRows(state, set),
    balance: winLoss(state, set),
    theirs: opponentAttackRows(state, set),
    positions: byPosition(state, set),
    points: pointDistribution(state, set),
  };
}
export type QuickData = ReturnType<typeof quickData>;
