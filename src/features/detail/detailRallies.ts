import { serverAt } from '../../domain/analysis/opponentReport';
import { pointDistribution } from '../../domain/analysis/pointDistribution';
import { analysisScore, analysisSets } from '../../domain/analysis/quickAnalysis';
import { applyScoreEvent } from '../../domain/match/scoring';
import type { GameState } from '../../contracts/match';
import type { MatchEvent } from '../../contracts/events';
import type { TeamSide } from '../../contracts/lineup';

const ENDS = ['kill', 'err', 'blk'];

/** Whose action ended the rally: her kill, ace or error, her blocked attack or the serve she could not pass. */
function ownPlayer(event: MatchEvent): string | undefined {
  if (event.kind === 'point') return event.playerId;
  if (event.kind !== 'stat') return undefined;
  const { skill, code = '' } = event;
  const ended =
    skill === 'attack' ? ENDS.includes(code) : skill === 'serve' ? code === '#' || code === '=' : code === '=';
  return ended ? event.playerId : undefined;
}

function theirPlayer(state: GameState, event: MatchEvent, index: number): string | undefined {
  if (event.kind === 'oppAttack') return ENDS.includes(event.code) ? event.num.trim() : undefined;
  if (event.kind === 'stat' && event.skill === 'serve' && event.oppPass === '=') return event.oppPassNum;
  if (event.kind === 'point' && event.oppNum) return event.oppNum.trim();
  const served =
    (event.kind === 'point' && event.reason === 'opp_serve_error') ||
    (event.kind === 'stat' && event.skill === 'pass' && event.code === '=');
  return served ? serverAt(state, event.set, index) : undefined;
}

/** Point ID → the players of one team who decided that rally. */
export function decidedBy(state: GameState, team: TeamSide): Map<string, string[]> {
  const players = new Map<string, string[]>();
  const rally = (event: MatchEvent) => `${event.set}:${event.rallyId ?? event.id}`;
  state.events.forEach((event, index) => {
    const id = team === 'own' ? ownPlayer(event) : theirPlayer(state, event, index);
    if (id) players.set(rally(event), [...(players.get(rally(event)) ?? []), id]);
  });
  return new Map(state.events.map((event) => [event.id, players.get(rally(event)) ?? []]));
}

type Score = Record<TeamSide, number>;
const STAGES = [8, 16, 21] as const;

/** The score when the first team reached 8, 16 and 21. */
function stages(state: GameState, set: number): (Score | null)[] {
  const score: Score = { own: 0, opponent: 0 };
  const reached: (Score | null)[] = STAGES.map(() => null);
  for (const event of state.events) {
    if (event.set !== set) continue;
    applyScoreEvent(score, event);
    STAGES.forEach((points, stage) => {
      if (Math.max(score.own, score.opponent) === points) reached[stage] ??= { ...score };
    });
  }
  return reached;
}

/** One line per set: how it went and where both teams got their points. */
export function setRows(state: GameState, filter: number | null) {
  const played = analysisSets(state).filter((set) => {
    const { own, opponent } = analysisScore(state, set);
    return own + opponent > 0;
  });
  return (filter === null ? played : played.filter((set) => set === filter)).map((set) => {
    const { rows } = pointDistribution(state, set);
    const sources = (team: 1 | 2) => {
      const [kills, aces, blocks, ...errors] = rows.map((row) => row[team]);
      return [kills, aces, blocks, errors.reduce((sum, count) => sum + count, 0)];
    };
    return {
      set,
      stages: stages(state, set),
      score: analysisScore(state, set),
      own: sources(1),
      opponent: sources(2),
    };
  });
}
