import { describe, expect, it } from 'vitest';
import { defaultLineup, emptyStartingLineup } from '../../src/domain/lineup/court';
import { correctRoster, hasMatch, removalProblem } from '../../src/domain/roster/matchRoster';
import { activePlayers, validLineup, validateRoster } from '../../src/domain/roster/roster';
import { GameState } from '../../src/contracts/match';
import { Player } from '../../src/contracts/lineup';
import { calculateStats } from '../../src/domain/analysis/matchStats';
import { legalSubsIn } from '../../src/domain/lineup/substitutions';
import { localDate, parseMatchDate, validMatchDate } from '../../src/domain/match/matchDate';
import { attack, makeGame } from '../fixtures/game';

const player = (id: string, number: string, role: Player['role'] = 'outside'): Player => ({
  id,
  number,
  name: id,
  role,
});

describe('IDS-118 AK118-01/02 · match roster validation', () => {
  it('accepts 14, 15 and 18 selected players and still excludes unselected jersey errors', () => {
    const players = Array.from({ length: 19 }, (_, i) => player(String(i), String(i)));
    players[18].number = '0';
    for (const count of [14, 15, 18]) {
      const selection = activePlayers({ players, activeRosterIds: players.slice(0, count).map((p) => p.id) });
      expect(validateRoster(selection).valid).toBe(true);
    }
    expect(validateRoster(players).valid).toBe(false);
    expect(validateRoster([]).valid).toBe(true);
  });

  it('marks every duplicate and each missing number without changing input', () => {
    const roster = [
      player('A', '5'),
      player('B', '05'),
      player('C', '005'),
      player('D', ' '),
      player('E', ''),
      player('F', '12'),
    ];
    const result = validateRoster(roster);
    expect([...result.duplicate]).toEqual(['A', 'B', 'C']);
    expect([...result.missing]).toEqual(['D', 'E']);
    expect(result.valid).toBe(false);
    expect(roster.map((p) => p.number)).toEqual(['5', '05', '005', ' ', '', '12']);
    expect(validateRoster([player('X', '9007199254740992'), player('Y', '9007199254740993')]).valid).toBe(true);
    expect(validateRoster([player('X', '00'), player('Y', '0')]).valid).toBe(false);
  });
});

describe('IDS-82 AK82-01/04/05 · match references and history', () => {
  it('starts a new match without chosen liberos and still carries a confirmed libero into set two (IDS-134 R5)', () => {
    const saved = makeGame();
    saved.players.push(player('L', '9', 'libero'), player('M', '10', 'libero'));
    saved.lineups[1] = { ...saved.lineups[1], liberoId: 'L', libero2Id: 'M', liberoReplaces: ['C', 'F'] };
    expect(emptyStartingLineup()).toMatchObject({
      positions: [null, null, null, null, null, null],
      liberoId: null,
      libero2Id: null,
      liberoReplaces: [],
      firstServe: null,
    });
    expect(defaultLineup(saved, 2)).toMatchObject({
      positions: ['A', 'B', 'C', 'D', 'E', 'F'],
      firstServe: 'own',
      liberoId: 'L',
      libero2Id: 'M',
      liberoReplaces: ['C', 'F'],
    });
    expect(saved.lineups[1].firstServe).toBe('opponent');
  });

  it('recognises lineups and pending work without recorded points', () => {
    const game = makeGame();
    expect(hasMatch(game)).toBe(true);
    expect(hasMatch({ ...game, lineups: {} })).toBe(false);
    expect(
      hasMatch({
        ...game,
        lineups: {},
        pending: { id: 'r', set: 1, step: 'our_attack', servingTeam: 'own', actions: [], history: [] },
      }),
    ).toBe(true);
  });

  it('drops unavailable and invalid-role template references, but retains valid selections', () => {
    const game = makeGame();
    const original = game.lineups[1];
    const saved: GameState = {
      ...game,
      players: [...game.players, player('L', '9', 'libero'), player('M', '10')],
      activeRosterIds: ['A', 'B', 'D', 'E', 'F', 'L', 'M'],
      lineups: {},
      templateLineup: {
        ...original,
        positions: ['A', 'B', 'C', 'L', 'E', 'F'],
        liberoId: 'M',
        liberoReplaces: ['C', 'E'],
      },
    };
    const template = defaultLineup(saved, 1);
    expect(template).toMatchObject({ positions: ['A', 'B', null, null, 'E', 'F'], liberoId: null, liberoReplaces: [] });
    expect(validLineup(template, activePlayers(saved))).toBe(false);
    expect(defaultLineup({ ...game, activeRosterIds: ['A', 'B', 'D', 'E', 'F'] }, 2).positions).toEqual([
      'A',
      'B',
      null,
      'D',
      'E',
      'F',
    ]);
  });

  it('allows deselection and reactivation without changing historical statistics or ids', () => {
    const bench = player('G', '7');
    const game = makeGame([
      { ...attack('kill', 'kill'), playerId: 'G' },
      { ...attack('error', 'err'), playerId: 'G' },
    ]);
    game.players.push(bench);
    game.activeRosterIds = game.players.map((p) => p.id);
    // Off court, every detail stays correctable after she has played. On court she cannot become a libero.
    expect(
      correctRoster(
        game,
        game.players.map((p) => (p === bench ? { ...p, role: 'libero', name: 'New' } : p)),
      )?.players[6],
    ).toMatchObject({ id: 'G', role: 'libero', name: 'New' });
    expect(
      correctRoster(
        game,
        game.players.map((p) => (p.id === 'B' ? { ...p, role: 'middle' } : p)),
      )?.events,
    ).toBe(game.events);
    expect(
      correctRoster(
        game,
        game.players.map((p) => (p.id === 'B' ? { ...p, role: 'libero' } : p)),
      ),
    ).toBeNull();
    const removed = correctRoster(game, game.players.slice(0, 6))!;
    expect(activePlayers(removed).map((p) => p.id)).toEqual(['A', 'B', 'C', 'D', 'E', 'F']);
    expect(legalSubsIn(removed, 1, 'A', game.lineups[1].positions)).toEqual([]);
    expect(removed.players.find((p) => p.id === 'G')).toEqual(bench);
    expect(removed.events).toBe(game.events);
    const stats = calculateStats(removed, null);
    expect(stats.players.find((row) => row.player.id === 'G')?.attack).toMatchObject({
      total: 2,
      plus: 1,
      minus: 1,
      value: 0,
    });
    expect(stats.team.attack).toMatchObject({ total: 2, value: 0 });
    const reactivated = correctRoster(removed, game.players)!;
    expect(reactivated.players.map((p) => p.id)).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G']);
    expect(calculateStats(reactivated, null)).toEqual(stats);
  });

  it('blocks removing current base, substitute, both phase liberos and the required return', () => {
    const game = makeGame([{ kind: 'sub', id: 'sub', inId: 'G', outId: 'A', counts: true, set: 1, timestamp: 1000 }]);
    game.players.push(player('G', '7'), player('L', '8', 'libero'), player('M', '9', 'libero'), player('N', '10'));
    game.lineups[1] = { ...game.lineups[1], liberoId: 'L', libero2Id: 'M', liberoReplaces: ['E'] };
    for (const id of ['A', 'E', 'G', 'L', 'M']) expect(removalProblem(game, id)).toMatch(/needed/);
    expect(removalProblem(game, 'N')).toBeNull();
    expect(
      removalProblem(
        { ...game, pending: { id: 'r', set: 1, step: 'our_attack', servingTeam: 'own', actions: [], history: [] } },
        'N',
      ),
    ).toMatch(/open rally/);
    expect(
      correctRoster(
        game,
        game.players.filter((p) => p.id !== 'A'),
      ),
    ).toBeNull();
  });
});

describe('IDS-84 AK84-01 · local calendar dates', () => {
  it('recognises calendar dates without shifting them into UTC', () => {
    expect(validMatchDate('2028-02-29')).toBe(true);
    expect(validMatchDate('2027-02-29')).toBe(false);
    expect(validMatchDate('2026-01-01T10:00:00Z')).toBe(false);
    expect(localDate(parseMatchDate('2026-01-01'))).toBe('2026-01-01');
    expect(parseMatchDate('2026-01-01T10:00:00.000Z').toISOString()).toBe('2026-01-01T10:00:00.000Z');
  });
});
