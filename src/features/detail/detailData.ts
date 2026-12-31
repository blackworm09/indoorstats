import {
  attackBreakdown,
  attackByPhase,
  attackByRotation,
  passRows,
  serveRows,
  setterRows,
  winLoss,
  type ScaleRow,
} from '../../application/analysis/analysis';
import { firstBallSideOut, opponentFirstBallSideOut, type Share } from '../../domain/analysis/firstBall';
import {
  opponentAttackByRotation,
  opponentAttackRows,
  opponentRotationRows,
  opponentServeRows,
} from '../../domain/analysis/opponentReport';
import {
  type FirstBallSet,
  hitterShares,
  opponentFirstBallSets,
  ownFirstBallSets,
} from '../../domain/analysis/setDistribution';
import { oppPassRows } from '../../domain/lineup/opponentCourt';
import { pointDistribution } from '../../domain/analysis/pointDistribution';
import { quickPoints } from '../../domain/analysis/quickAnalysis';
import { ROLE_SHORT, type Player, type TeamSide } from '../../contracts/lineup';
import { type GameState } from '../../contracts/match';
import { playerLabel } from '../../shared/formatting/playerStats';
import { catRole } from '../../domain/analysis/analysisRules';
import { knownOpponents } from '../../domain/roster/knownOpponents';

export interface Person {
  id: string; // our player ID or their jersey number, '' = nobody was tapped
  number: string;
  name: string;
  role: string | null;
}
interface Rate {
  eff: number | null;
  total: number;
}
type Situation = 'in' | 'out' | 'transition';
interface Attempts {
  total: number;
  net: number; // kills minus errors and blocked
}
interface AttackLine {
  total: number;
  kills: number;
  errors: number;
  blocked: number;
  situations: Record<Situation, Rate>;
}
interface ReceptionLine {
  total: number;
  errors: number;
  positive: number;
  perfect: number;
}
interface ServeLine {
  total: number;
  aces: number;
  errors: number;
}
type By<Line> = (Line & { id: string })[];

/** What the tables need from a team. Everything else follows from it, the same way for both teams. */
interface Source {
  people: Person[];
  attack: By<AttackLine>;
  attackTeam: AttackLine;
  perRotation: Map<string, Attempts[]>;
  roster: Player[];
  sets: FirstBallSet[];
  setters: { id: string; total: number; assists: number; eff: number | null }[];
  reception: By<ReceptionLine>;
  receptionTeam: ReceptionLine;
  serve: By<ServeLine>;
  rotations: { rotation: number; sideOut: Share; breakPoint: Share; won: number; total: number }[];
  balance: Record<string, number>;
  sideOut: Share;
  firstBall: Share | null;
  breakPoint: Share;
}

const passLine = ({ n, counts }: Pick<ScaleRow, 'n' | 'counts'>): ReceptionLine => ({
  total: n,
  errors: counts['='],
  positive: counts['#'] + counts['+'],
  perfect: counts['#'],
});
const NO_PASS: ReceptionLine = { total: 0, errors: 0, positive: 0, perfect: 0 };
const NO_ATTACK: AttackLine = {
  total: 0,
  kills: 0,
  errors: 0,
  blocked: 0,
  situations: { in: { eff: null, total: 0 }, out: { eff: null, total: 0 }, transition: { eff: null, total: 0 } },
};

function ownSource(state: GameState, set: number | null): Source {
  const phases = new Map(attackByPhase(state, set).map((row) => [row.id, row.byPhase]));
  const attack = attackBreakdown(state, set).map(({ id, counts, line }) => {
    const rate = (situation: Situation): Rate => {
      const part = phases.get(id)?.[situation];
      return { eff: part?.eff ?? null, total: part?.att ?? 0 };
    };
    return {
      id,
      total: line.att,
      kills: counts.kill,
      errors: counts.err,
      blocked: counts.blk,
      situations: { in: rate('in'), out: rate('out'), transition: rate('transition') },
    };
  });
  const reception = passRows(state, set).map((row) => ({ id: row.id, ...passLine(row) }));
  const { rotations, phaseTotals } = quickPoints(state, set);
  return {
    people: state.players.map((player, index) => ({
      id: player.id,
      number: player.number.trim(),
      name: player.name.trim() || playerLabel(player, index),
      role: ROLE_SHORT[player.role],
    })),
    attack: attack.slice(1),
    attackTeam: attack[0] ?? NO_ATTACK,
    perRotation: new Map(
      attackByRotation(state, set).rows.map(({ id, byRot }) => [
        id,
        byRot.map(({ att, kills, neg }) => ({ total: att, net: kills - neg })),
      ]),
    ),
    roster: state.players,
    sets: ownFirstBallSets(state, null),
    setters: setterRows(state, null).map(({ id, att, assists, eff }) => ({ id, total: att, assists, eff })),
    reception: reception.slice(1),
    receptionTeam: reception[0] ?? NO_PASS,
    serve: serveRows(state, set)
      .slice(1)
      .map(({ id, n, counts }) => ({ id, total: n, aces: counts['#'], errors: counts['='] })),
    rotations: rotations.map(({ rotation, so, bp, won, total }) => ({
      rotation,
      sideOut: so,
      breakPoint: bp,
      won,
      total,
    })),
    balance: winLoss(state, set),
    sideOut: phaseTotals.so,
    firstBall: firstBallSideOut(state, set),
    breakPoint: phaseTotals.bp,
  };
}

const inverse = ({ won, total }: Share): Share => ({ won: total - won, total });
type TheirLine = Pick<AttackLine, 'total' | 'kills' | 'errors' | 'blocked'>;
const rateOf = ({ total, kills, errors, blocked }: TheirLine): Rate => ({
  eff: total ? (kills - errors - blocked) / total : null,
  total,
});
const sumLines = (lines: TheirLine[]): TheirLine =>
  lines.reduce(
    (sum, line) => ({
      total: sum.total + line.total,
      kills: sum.kills + line.kills,
      errors: sum.errors + line.errors,
      blocked: sum.blocked + line.blocked,
    }),
    { total: 0, kills: 0, errors: 0, blocked: 0 },
  );
type TheirAttack = ReturnType<typeof opponentAttackRows>[number];
const theirAttackLine = (rows: TheirAttack[]): AttackLine => {
  const rate = (situation: Situation) => rateOf(sumLines(rows.map((row) => row.situations[situation])));
  return { ...sumLines(rows), situations: { in: rate('in'), out: rate('out'), transition: rate('transition') } };
};

/** Their points won minus given away, counted like ours: kills and aces against errors, blocked balls, being aced and other faults. */
function theirBalance(faults: string[], attack: By<AttackLine>, serve: By<ServeLine>, reception: By<ReceptionLine>) {
  const balance: Record<string, number> = {};
  const add = (id: string, value: number) => (balance[id] = (balance[id] ?? 0) + value);
  attack.forEach((row) => add(row.id, row.kills - row.errors - row.blocked));
  serve.forEach((row) => add(row.id, row.aces - row.errors));
  reception.forEach((row) => add(row.id, -row.errors));
  faults.forEach((id) => add(id, -1));
  return balance;
}

function opponentSource(state: GameState, set: number | null): Source {
  const attacks = opponentAttackRows(state, set);
  const attack = attacks.map((row) => ({ id: row.id, ...theirAttackLine([row]) }));
  const reception = oppPassRows(state, set, null).map((row) => ({ id: row.id, ...passLine(row) }));
  const serve = opponentServeRows(state, set);
  const faults = state.events.flatMap((event) =>
    event.kind === 'point' && event.oppNum && (set === null || event.set === set) ? [event.oppNum.trim()] : [],
  );
  const { phaseTotals } = quickPoints(state, set);
  const people = knownOpponents(state).map(({ number, name, role }) => ({
    id: number,
    number,
    name,
    role: ROLE_SHORT[role],
  }));
  // Older matches can hold attackers who are in no lineup. Where she attacked tells her position.
  const extra = opponentAttackRows(state, null)
    .filter((row) => row.id && !people.some(({ id }) => id === row.id))
    .map((row) => ({ id: row.id, number: row.id, name: '', role: catRole(row.cat) }));
  return {
    people: [...people, ...extra],
    attack,
    attackTeam: theirAttackLine(attacks),
    perRotation: new Map(
      [...opponentAttackByRotation(state, set)].map(([id, lines]) => [
        id,
        lines.map(({ total, kills, errors, blocked }) => ({ total, net: kills - errors - blocked })),
      ]),
    ),
    roster: knownOpponents(state),
    sets: opponentFirstBallSets(state, null),
    setters: [], // which of their setters touched the ball is not recorded
    reception: reception.slice(1),
    receptionTeam: reception[0] ?? NO_PASS,
    serve,
    rotations: opponentRotationRows(state, set).map((row) => ({
      ...row,
      won: row.sideOut.won + row.breakPoint.won,
      total: row.sideOut.total + row.breakPoint.total,
    })),
    balance: theirBalance(faults, attack, serve, reception.slice(1)),
    sideOut: inverse(phaseTotals.bp),
    firstBall: opponentFirstBallSideOut(state, set),
    breakPoint: inverse(phaseTotals.so),
  };
}

const byTotal = <Row extends { id: string; total: number }>(rows: Row[]) =>
  [...rows].sort((a, b) => Number(!a.id) - Number(!b.id) || b.total - a.total);

const ROTATIONS = [0, 1, 2, 3, 4, 5];
const total = (values: number[]) => values.reduce((sum, value) => sum + value, 0);

/** The attack table once more, split by rotation. */
function attackRotations(attack: By<AttackLine>, perRotation: Source['perRotation']) {
  const rate = (parts: Attempts[]): Rate => {
    const attempts = total(parts.map((part) => part.total));
    return { total: attempts, eff: attempts ? total(parts.map((part) => part.net)) / attempts : null };
  };
  const rows = attack.map(({ id }) => {
    const parts = perRotation.get(id) ?? [];
    return { id, rotations: ROTATIONS.map((i) => rate(parts.slice(i, i + 1))) };
  });
  return { rows, team: ROTATIONS.map((i) => rate([...perRotation.values()].map((parts) => parts[i]))) };
}

/** Who gets the ball: per rotation and overall after # and +, next to the ! balls. */
function distribution(sets: FirstBallSet[]) {
  const good = hitterShares(sets, 'good');
  const ok = hitterShares(sets, 'ok');
  const counts = ROTATIONS.map((i) => new Map(hitterShares(sets, 'good', i + 1).map(({ id, count }) => [id, count])));
  const line = (rows: typeof good, id: string) => {
    const row = rows.find((candidate) => candidate.id === id);
    return { count: row?.count ?? 0, share: row?.share ?? null };
  };
  return {
    rows: [...new Set([...good, ...ok].map(({ id }) => id))].map((id) => ({
      id,
      rotations: counts.map((rotation) => rotation.get(id) ?? 0),
      good: line(good, id),
      ok: line(ok, id),
    })),
    team: {
      rotations: counts.map((rotation) => total([...rotation.values()])),
      good: total(good.map(({ count }) => count)),
      ok: total(ok.map(({ count }) => count)),
    },
  };
}

/** Points per player. Who blocked is not recorded, so blocks only exist for the team. */
function pointRows({ attack, serve, balance }: Source, blocks: number) {
  const ids = new Set([...attack, ...serve].map(({ id }) => id));
  Object.keys(balance).forEach((id) => ids.add(id));
  const rows = [...ids]
    .map((id) => {
      const kills = attack.find((row) => row.id === id)?.kills ?? 0;
      const aces = serve.find((row) => row.id === id)?.aces ?? 0;
      return { id, kills, aces, total: kills + aces, balance: balance[id] ?? 0 };
    })
    .filter((row) => row.total || row.balance);
  const sum = (key: 'kills' | 'aces' | 'total' | 'balance') => rows.reduce((total, row) => total + row[key], 0);
  return {
    rows: byTotal(rows),
    team: { kills: sum('kills'), aces: sum('aces'), blocks, total: sum('total') + blocks, balance: sum('balance') },
  };
}

/** Everything the Detail page shows about one team. The setter distribution always covers the whole match. */
export function detailData(state: GameState, set: number | null, team: TeamSide) {
  const source = team === 'own' ? ownSource(state, set) : opponentSource(state, set);
  const [, ownBlocks, theirBlocks] = pointDistribution(state, set).rows.find(([label]) => label === 'Blocks')!;
  const { attack, reception, serve, people, sets, perRotation, ...rest } = source;
  return {
    ...rest,
    person: (id: string): Person => people.find((row) => row.id === id) ?? { id, number: id, name: '', role: null },
    attack: byTotal(attack),
    attackRotations: attackRotations(byTotal(attack), perRotation),
    reception: byTotal(reception),
    serve: byTotal(serve),
    setter: distribution(sets),
    points: pointRows(source, team === 'own' ? ownBlocks : theirBlocks),
  };
}
export type DetailData = ReturnType<typeof detailData>;
