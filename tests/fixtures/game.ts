import type { GameState } from '../../src/contracts/match';
import type { MatchEvent, PointEvent, StatEvent, AttackCode } from '../../src/contracts/events';
import type { TeamSide } from '../../src/contracts/lineup';

export function makeGame(events: MatchEvent[] = []): GameState {
  return {
    players: ['A', 'B', 'C', 'D', 'E', 'F'].map((id, i) => ({
      id,
      name: id,
      number: String(i + 1),
      role: i === 0 ? 'setter' : 'outside',
    })),
    events,
    setHistory: [],
    sets: { own: 0, opponent: 0 },
    matchDate: '2026-01-01',
    opponentName: 'Synthetic opponent',
    autoScore: true,
    subLimit: 6,
    pending: null,
    lineups: {
      1: {
        positions: ['A', 'B', 'C', 'D', 'E', 'F'],
        liberoId: null,
        liberoReplaces: [],
        firstServe: 'opponent',
      },
    },
  };
}

export function point(id: string, team: TeamSide, set = 1): PointEvent {
  return {
    kind: 'point',
    id,
    team,
    set,
    timestamp: 1000,
  };
}

export function attack(id: string, code: AttackCode, awardedPoint: TeamSide | null = null, set = 1): StatEvent {
  return {
    kind: 'stat',
    id,
    set,
    playerId: 'A',
    skill: 'attack',
    code,
    grade: code === 'kill' ? 'plus' : code === 'err' || code === 'blk' ? 'minus' : 'zero',
    point: awardedPoint,
    timestamp: 1000,
  };
}

export function attackSample(): StatEvent[] {
  return [
    attack('a1', 'kill', 'own'),
    attack('a2', 'kill', 'own'),
    attack('a3', 'kill', 'own'),
    attack('a4', 'kill', 'own'),
    attack('a5', 'kill', 'own'),
    attack('a6', 'err', 'opponent'),
    attack('a7', 'blk', 'opponent'),
    attack('a8', 'play'),
    attack('a9', 'play'),
    attack('a10', 'play'),
  ];
}

export function pointsForSetScores(scores: GameState['setHistory']): PointEvent[] {
  return scores.flatMap((score, i) => [
    ...Array.from({ length: score.own }, (_, j) => point('s' + (i + 1) + '-own-' + j, 'own', i + 1)),
    ...Array.from({ length: score.opponent }, (_, j) => point('s' + (i + 1) + '-opp-' + j, 'opponent', i + 1)),
  ]);
}

export function setsFromHistory(history: GameState['setHistory']): GameState['sets'] {
  return {
    own: history.filter((s) => s.own > s.opponent).length,
    opponent: history.filter((s) => s.opponent > s.own).length,
  };
}
