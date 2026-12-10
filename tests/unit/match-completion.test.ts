import { describe, expect, it } from 'vitest';
import type { GameState, MatchEvent, TeamSide, SetLineup } from '../../src/types';
import {
  completeSet,
  currentSetNumber,
  getSetEndWinner,
  isMatchOver,
  scoreForSet,
  willFinishMatch,
} from '../../src/utils';
import { makeGame, point } from '../fixtures/game';

type Score = GameState['sets'];

const ownWin: Score = { own: 25, opponent: 20 };
const opponentWin: Score = { own: 20, opponent: 25 };

function eventsForScore(score: Score, set: number): MatchEvent[] {
  const events: MatchEvent[] = [];
  let own = 0;
  let opponent = 0;

  const add = (team: TeamSide) => {
    events.push(point(`set-${set}-point-${events.length + 1}`, team, set));
  };

  while (own < score.own && opponent < score.opponent) {
    add('own');
    own++;
    add('opponent');
    opponent++;
  }
  while (own < score.own) {
    add('own');
    own++;
  }
  while (opponent < score.opponent) {
    add('opponent');
    opponent++;
  }

  return events;
}

function makeState(
  history: Score[],
  sets: Score,
  currentScore: Score,
  fallback = false,
): GameState {
  const set = history.length + 1;
  const events = [
    ...history.flatMap((score, i) => eventsForScore(score, i + 1)),
    ...eventsForScore(currentScore, set),
  ];
  const game = makeGame(events);
  const lineup = game.lineups[1];
  const lineups: Record<number, SetLineup> = {};

  for (let n = 1; n <= set; n++) {
    if (fallback && n === set) continue;
    lineups[n] = {
      ...lineup,
      positions: [...lineup.positions],
      liberoReplaces: [...lineup.liberoReplaces],
    };
  }

  return {
    ...game,
    sets: { ...sets },
    setHistory: history.map(score => ({ ...score })),
    lineups,
    templateLineup: { ...lineup, firstServe: 'own' },
    pending: {
      id: 'synthetic-pending',
      set,
      servingTeam: 'opponent',
      step: 'opp_serve',
      actions: [],
      history: [],
    },
  };
}

interface CompletionCase {
  id: string;
  history: Score[];
  before: Score;
  score: Score;
  winner: TeamSide;
  after: Score;
  finished: boolean;
  fallback?: boolean;
}

const cases: CompletionCase[] = [
  {
    id: 'MC01 own second set',
    history: [ownWin],
    before: { own: 1, opponent: 0 },
    score: { own: 25, opponent: 20 },
    winner: 'own',
    after: { own: 2, opponent: 0 },
    finished: false,
  },
  {
    id: 'MC02 opponent second set with template fallback',
    history: [opponentWin],
    before: { own: 0, opponent: 1 },
    score: { own: 20, opponent: 25 },
    winner: 'opponent',
    after: { own: 0, opponent: 2 },
    finished: false,
    fallback: true,
  },
  {
    id: 'MC03 own 3-0 win',
    history: [ownWin, ownWin],
    before: { own: 2, opponent: 0 },
    score: { own: 25, opponent: 20 },
    winner: 'own',
    after: { own: 3, opponent: 0 },
    finished: true,
  },
  {
    id: 'MC04 own 3-1 win',
    history: [ownWin, opponentWin, ownWin],
    before: { own: 2, opponent: 1 },
    score: { own: 26, opponent: 24 },
    winner: 'own',
    after: { own: 3, opponent: 1 },
    finished: true,
  },
  {
    id: 'MC05 own 3-2 win',
    history: [ownWin, opponentWin, ownWin, opponentWin],
    before: { own: 2, opponent: 2 },
    score: { own: 16, opponent: 14 },
    winner: 'own',
    after: { own: 3, opponent: 2 },
    finished: true,
  },
  {
    id: 'MC06 opponent 0-3 win',
    history: [opponentWin, opponentWin],
    before: { own: 0, opponent: 2 },
    score: { own: 20, opponent: 25 },
    winner: 'opponent',
    after: { own: 0, opponent: 3 },
    finished: true,
  },
  {
    id: 'MC07 opponent 1-3 win',
    history: [opponentWin, ownWin, opponentWin],
    before: { own: 1, opponent: 2 },
    score: { own: 24, opponent: 26 },
    winner: 'opponent',
    after: { own: 1, opponent: 3 },
    finished: true,
  },
  {
    id: 'MC08 opponent 2-3 win',
    history: [ownWin, opponentWin, ownWin, opponentWin],
    before: { own: 2, opponent: 2 },
    score: { own: 14, opponent: 16 },
    winner: 'opponent',
    after: { own: 2, opponent: 3 },
    finished: true,
  },
];

// IDS-41 T01/RF02: independently specified match outcomes.
describe('regular match completion', () => {
  it.each(cases)('$id', test => {
    const state = makeState(
      test.history, test.before, test.score, test.fallback,
    );
    const original = structuredClone(state);
    const set = currentSetNumber(state);
    const score = scoreForSet(state.events, set);

    expect(set).toBe(test.history.length + 1);
    expect(score).toEqual(test.score);
    expect(isMatchOver(state.sets)).toBe(false);
    expect(getSetEndWinner(score, set, false)).toBe(test.winner);
    expect(willFinishMatch(state.sets, test.winner)).toBe(test.finished);
    expect(state).toEqual(original);

    const completed = completeSet(state, test.winner);

    expect(completed).toEqual({
      ...original,
      sets: test.after,
      setHistory: [...test.history, test.score],
      pending: null,
      templateLineup: test.fallback
        ? original.templateLineup
        : original.lineups[set],
    });
    expect(isMatchOver(completed.sets)).toBe(test.finished);
    expect(state).toEqual(original);
    expect(completed).not.toBe(state);
  });

  const fifthSetCases: {
    id: string;
    score: Score;
    winner: TeamSide | null;
  }[] = [
    { id: 'MC09 15-14 continues', score: { own: 15, opponent: 14 }, winner: null },
    { id: 'MC10 14-15 continues', score: { own: 14, opponent: 15 }, winner: null },
    { id: 'MC11 16-14 winner', score: { own: 16, opponent: 14 }, winner: 'own' },
    { id: 'MC12 14-16 winner', score: { own: 14, opponent: 16 }, winner: 'opponent' },
  ];

  it.each(fifthSetCases)('$id', test => {
    const state = makeState(
      [ownWin, opponentWin, ownWin, opponentWin],
      { own: 2, opponent: 2 },
      test.score,
    );
    const original = structuredClone(state);
    const set = currentSetNumber(state);
    const score = scoreForSet(state.events, set);

    expect(set).toBe(5);
    expect(score).toEqual(test.score);
    expect(isMatchOver(state.sets)).toBe(false);
    expect(getSetEndWinner(score, set, false)).toBe(test.winner);
    expect(state).toEqual(original);
  });

  it('MC13 suppresses set-end detection after match completion', () => {
    const finalSets: Score = { own: 3, opponent: 2 };
    const finalScore: Score = { own: 16, opponent: 14 };

    expect(isMatchOver(finalSets)).toBe(true);
    expect(getSetEndWinner(finalScore, 5, true)).toBeNull();
  });
});

describe('existing behavior characterization, not a normative rule', () => {
  it('MC14 preserves the manually confirmed set transition at 10-8', () => {
    const state = makeState(
      [ownWin, opponentWin, ownWin],
      { own: 2, opponent: 1 },
      { own: 10, opponent: 8 },
    );
    const original = structuredClone(state);
    const score = scoreForSet(state.events, 4);

    expect(score).toEqual({ own: 10, opponent: 8 });
    expect(getSetEndWinner(score, 4, false)).toBeNull();
    expect(isMatchOver(state.sets)).toBe(false);

    // Explicit confirmation is represented by calling the transition.
    // The manual confirmation UI itself is not tested.
    const completed = completeSet(state, 'own');

    expect(completed).toEqual({
      ...original,
      sets: { own: 3, opponent: 1 },
      setHistory: [...original.setHistory, { own: 10, opponent: 8 }],
      pending: null,
      templateLineup: original.lineups[4],
    });
    expect(isMatchOver(completed.sets)).toBe(true);
    expect(state).toEqual(original);
  });
});
