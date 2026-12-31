import { courtState } from '../../src/domain/lineup/court';
import { freshRally, transitionRally, type RallyAction } from '../../src/domain/rally/rallyEngine';
import { oppCourt } from '../../src/domain/lineup/opponentCourt';
import { currentSetNumber, isSetWon, pointWinner, scoreForSet } from '../../src/domain/match/scoring';
import type { AttackCode, RallyStep, ScaleCode } from '../../src/contracts/events';
import type { GameState } from '../../src/contracts/match';
import type { OppLineup, Player, TeamSide } from '../../src/contracts/lineup';

const PLAYERS: [string, string, Player['role']][] = [
  ['1', 'Ada', 'setter'],
  ['4', 'Bea', 'outside'],
  ['7', 'Cleo', 'middle'],
  ['9', 'Dora', 'opposite'],
  ['11', 'Edda', 'outside'],
  ['14', 'Fay', 'middle'],
];

const SCALE: [ScaleCode, number][] = [
  ['#', 10],
  ['+', 36],
  ['!', 26],
  ['-', 18],
  ['/', 4],
  ['=', 6],
];
const RESULT: [AttackCode, number][] = [
  ['kill', 40],
  ['play', 38],
  ['err', 9],
  ['blk', 8],
  ['rec', 5],
];
const THEIR_ATTACKER: [number, number][] = [
  [3, 7],
  [1, 3],
  [4, 2],
  [2, 2],
  [5, 1],
];
const players = PLAYERS.map(([number, name, role]): Player => ({ id: name, name, number, role }));

function createRandom() {
  let seed = 7;
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pick = <T>(options: readonly [T, number][]): T => {
    let left = next() * options.reduce((sum, [, weight]) => sum + weight, 0);
    return (options.find(([, weight]) => (left -= weight) < 0) ?? options[0])[0];
  };
  return { next, pick };
}
type Random = ReturnType<typeof createRandom>;
type Choice = { action: RallyAction; selected?: string; slot?: number };

/** One choice per rally step: who acts and what happens. */
const CHOICES: Record<RallyStep, (random: Random, positions: string[]) => Choice> = {
  our_serve: ({ next, pick }, positions) => ({
    selected: positions[0],
    slot: pick([
      [1, 2],
      [4, 1],
      [3, 2],
    ]),
    action: next() < 0.08 ? { kind: 'serve', code: '=' } : { kind: 'theirPass', code: pick(SCALE) },
  }),
  opp_serve: ({ next, pick }) => ({
    selected: pick([
      ['Bea', 5],
      ['Edda', 4],
      ['Dora', 2],
    ]),
    action: next() < 0.08 ? { kind: 'theirServiceError' } : { kind: 'pass', code: pick(SCALE) },
  }),
  our_attack: ({ next, pick }, positions) => ({
    selected: pick(
      positions
        .slice(1, 4)
        .filter((id) => id !== 'Ada')
        .map((id): [string, number] => [id, id === 'Cleo' || id === 'Fay' ? 1 : 2]),
    ),
    action: next() < 0.04 ? { kind: 'freeball' } : { kind: 'attack', code: pick(RESULT) },
  }),
  opp_attack: ({ pick }) => ({
    slot: pick(THEIR_ATTACKER),
    action: { kind: 'oppAttack', code: pick(RESULT) },
  }),
};

function emptyMatch(scouted: boolean): GameState {
  return {
    matchId: 'synthetic-analysis',
    teamName: 'Synthetic team',
    players: [...players],
    events: [],
    setHistory: [],
    sets: { own: 0, opponent: 0 },
    matchDate: '2026-01-01',
    opponentName: 'Synthetic opponent',
    autoScore: true,
    subLimit: 6,
    pending: null,
    oppScout: scouted,
    lineups: {},
    oppLineups: {},
    resume: { version: 1, matchId: 'synthetic-analysis', set: 1, location: { page: 'live' } },
  };
}

function withLineups(state: GameState, set: number): GameState {
  if (state.lineups[set]) return state;
  const ours = {
    positions: players.map(({ id }) => id),
    liberoId: null,
    liberoReplaces: [],
    firstServe: (set % 2 ? 'opponent' : 'own') as TeamSide,
  };
  const next = { ...state, lineups: { ...state.lineups, [set]: ours } };
  if (!state.oppScout) return next;
  const theirs: OppLineup = {
    nums: ['10', '16', '5', '13', '11', '2'],
    roles: ['S', 'OH', 'MB', 'OPP', 'OH', 'MB'],
    libero: { mode: 'none', rec: '', def: '', replaces: [] },
    capture: { kind: 'start' },
  };
  return { ...next, oppLineups: { ...state.oppLineups, [set]: theirs } };
}

function serving(state: GameState, set: number): TeamSide {
  const last = state.events.filter((event) => event.set === set && pointWinner(event)).at(-1);
  return (last && pointWinner(last)) || state.lineups[set].firstServe || 'own';
}

function closeSet(state: GameState, set: number): GameState {
  const score = scoreForSet(state.events, set);
  if (!isSetWon(score, set)) return state;
  const winner = score.own > score.opponent ? 'own' : 'opponent';
  return {
    ...state,
    setHistory: [...state.setHistory, score],
    sets: { ...state.sets, [winner]: state.sets[winner] + 1 },
  };
}

/** Plays a match rally by rally through the production flow. Same seed, same match. Names are invented. */
export function syntheticMatch({ scouted, points }: { scouted: boolean; points: number }): GameState {
  const random = createRandom();
  let ids = 0;
  const values = { eventId: () => `s${ids++}`, now: () => 1_000_000 + ids };

  const playRally = (state: GameState, set: number, id: string): GameState => {
    const court = courtState(state, set);
    const theirCourt = scouted ? oppCourt(state, set) : null;
    let rally = freshRally(serving(state, set), set, id);
    for (;;) {
      const { action, selected = null, slot = null } = CHOICES[rally.step](random, court.positions);
      const opponent = theirCourt && { court: theirCourt, selected: slot };
      const step = transitionRally(rally, action, { gameState: state, set, court, selected, opponent }, values);
      if (!step) throw new Error(`Rally step not possible: ${rally.step}`);
      if (step.kind !== 'pending') return { ...state, events: [...state.events, ...step.events] };
      rally = step.pending;
    }
  };

  let state = emptyMatch(scouted);
  for (let played = 0; played < points && Math.max(state.sets.own, state.sets.opponent) < 3; played++) {
    const set = currentSetNumber(state);
    state = closeSet(playRally(withLineups(state, set), set, `rally-${played}`), set);
  }
  return { ...state, resume: { ...state.resume!, set: currentSetNumber(state) } };
}
