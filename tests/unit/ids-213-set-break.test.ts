import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { knownOpponents } from '../../src/domain/roster/knownOpponents';
import { LiberoPanel } from '../../src/features/setBreak/LineupPanels';
import { ACCENT } from '../../src/features/setBreak/lineupStyles';
import { byNumber, choose, firstPanel, tapCourt } from '../../src/features/setBreak/panel';
import { SetBreak } from '../../src/features/setBreak/SetBreak';
import {
  chooseMode,
  clearSix,
  isComplete,
  isSame,
  nextEmpty,
  onlyAvailable,
  opponentDraft,
  opponentSix,
  ownDraft,
  ownSix,
  pickLibero,
  place,
  rotate,
  setterRotation,
  toggleReplaced,
  toOpponentLineup,
  toOwnLineup,
  type Six,
} from '../../src/features/setBreak/six';
import type { GameState } from '../../src/contracts/match';
import type { OppLineup, Player, SetLineup } from '../../src/contracts/lineup';
import type { PreparedDraft } from '../../src/contracts/resume';
import { emptyStartingLineup } from '../../src/domain/lineup/court';
import { withAddedPlayers } from '../../src/application/setup/opponentDraft';
import { syntheticMatch } from '../fixtures/syntheticMatch';

const six = (change: Partial<Six> = {}): Six => ({
  ids: ['1', '2', '3', '4', '5', '6'],
  roles: ['S', 'OH', 'MB', 'OPP', 'OH', 'MB'],
  libero: { mode: 'one', rec: 'L', def: '' },
  replaces: [2, 5],
  custom: false,
  ...change,
});

describe('IDS-213 lineup for both teams', () => {
  it('keeps our stored lineup unchanged when nobody edits it', () => {
    const player = (id: string, role: Player['role']): Player => ({ id, name: id, number: id, role });
    const players = [
      player('1', 'setter'),
      player('2', 'outside'),
      player('3', 'middle'),
      player('4', 'opposite'),
      player('5', 'outside'),
      player('6', 'middle'),
      player('8', 'libero'),
      player('9', 'libero'),
    ];
    const stored: SetLineup = {
      positions: ['1', '2', '3', '4', '5', '6'],
      liberoId: '8',
      libero2Id: '9',
      liberoReplaces: ['3', '5'],
      firstServe: 'own',
    };
    const model = ownSix(stored, players);
    expect(model).toMatchObject({ libero: { mode: 'two', rec: '8', def: '9' }, replaces: [2, 4], custom: true });
    expect(toOwnLineup(model, stored)).toEqual(stored);
    const libero = ownSix({ ...stored, liberoReplaces: [] }, players);
    expect(libero.replaces).toEqual([2, 5]);
  });

  it('keeps their stored lineup unchanged when nobody edits it', () => {
    const stored: OppLineup = {
      nums: ['10', '16', '5', '13', '11', '2'],
      roles: ['S', 'OH', 'MB', 'OPP', 'OH', 'MB'],
      libero: { mode: 'one', rec: '4', def: '', replaces: [1] },
    };
    expect(toOpponentLineup(opponentSix(stored))).toEqual(stored);
  });

  it('swaps two starters and lets the libero follow the players', () => {
    const next = place(six({ replaces: [1, 5], custom: true }), 0, { id: '2', role: 'outside' });
    expect(next.ids).toEqual(['2', '1', '3', '4', '5', '6']);
    expect(next.roles.slice(0, 2)).toEqual(['OH', 'S']);
    expect(next.replaces).toEqual([0, 5]);
  });

  it('brings someone new and keeps the middles as the ones the libero replaces', () => {
    expect(place(six(), 2, { id: '7', role: 'middle' })).toMatchObject({
      ids: ['1', '2', '7', '4', '5', '6'],
      replaces: [2, 5],
    });
    expect(place(six(), 2, { id: '7', role: 'outside' }).replaces).toEqual([5]);
  });

  it('rotates everyone one position, including whom the libero replaces', () => {
    const next = rotate(six(), 1);
    expect(next.ids).toEqual(['2', '3', '4', '5', '6', '1']);
    expect([...next.replaces].sort()).toEqual([1, 4]);
    expect(setterRotation(six())).toBe(1);
    expect(setterRotation(next)).toBe(6);
    expect(isSame(rotate(next, -1), six())).toBe(true);
    expect(isSame(next, six())).toBe(false);
  });

  it('is complete only with six players and a libero who replaces someone', () => {
    expect(isComplete(six())).toBe(true);
    expect(isComplete(clearSix(six()))).toBe(false);
    expect(nextEmpty(clearSix(six()), 5)).toBe(0);
    expect(nextEmpty(six(), 0)).toBeNull();
    const nobody = toggleReplaced(toggleReplaced(six(), 2), 5);
    expect(nobody.replaces).toEqual([]);
    expect(isComplete(nobody)).toBe(false);
    expect(isComplete(chooseMode(six(), 'none'))).toBe(true);
  });

  it('takes the libero out by tapping her again and trades two liberos between phases', () => {
    expect(pickLibero(six(), 'rec', 'L').libero).toEqual({ mode: 'none', rec: '', def: '' });
    const one = chooseMode(six(), 'two');
    expect(isComplete(one)).toBe(false);
    const two = pickLibero(one, 'def', 'M');
    expect(isComplete(two)).toBe(true);
    expect(pickLibero(two, 'def', 'L').libero).toEqual({ mode: 'two', rec: 'M', def: 'L' });
  });

  it('empties the position of a player who left the roster', () => {
    const court = ['1', '2', '3', '4', '5'].map((id) => ({ id, number: id, name: '', role: 'outside' as const }));
    const liberos = [{ id: 'L', number: '9', name: '', role: 'libero' as const }];
    expect(onlyAvailable(six(), court, liberos)).toMatchObject({ ids: ['1', '2', '3', '4', '5', ''], replaces: [2] });
    const all = [...court, { id: '6', number: '6', name: '', role: 'middle' as const }];
    const same = six();
    expect(onlyAvailable(same, all, liberos)).toBe(same);
    expect(onlyAvailable(six(), all, []).libero.rec).toBe('');
  });

  it('opens the player choice by tapping a position and closes it again', () => {
    const start = { six: six(), panel: firstPanel(six()) };
    expect(start.panel).toBeNull();
    const open = tapCourt(start, 4);
    expect(open.panel).toEqual({ kind: 'slot', slot: 4 });
    expect(tapCourt(open, 4).panel).toBeNull();
    expect(tapCourt(open, 2).panel).toEqual({ kind: 'slot', slot: 2 });
    expect(choose(open, { id: '9', role: 'outside' })).toMatchObject({
      panel: null,
      six: { ids: ['1', '2', '3', '4', '9', '6'] },
    });
    expect(choose(start, { id: '9', role: 'outside' })).toEqual(start);
  });

  it('moves on to the next empty position after clear all', () => {
    const empty = clearSix(six());
    const first = choose({ six: empty, panel: firstPanel(empty) }, { id: '1', role: 'setter' });
    expect(first.panel).toEqual({ kind: 'slot', slot: 1 });
  });

  it('uses the court to say whom the libero replaces', () => {
    const libero = { six: six(), panel: { kind: 'libero', phase: 'rec' } as const };
    expect(tapCourt(libero, 1)).toMatchObject({ panel: libero.panel, six: { replaces: [5, 1], custom: true } });
    expect(tapCourt({ ...libero, six: clearSix(six()) }, 1).six.replaces).toEqual([]);
    expect(choose(libero, { id: 'M', role: 'libero' }).six.libero.rec).toBe('M');
  });

  it('recognizes a typed number and never puts a libero on court', () => {
    const players = [
      { id: '7', number: '7', name: 'Zoe', role: 'outside' as const },
      { id: '4', number: '4', name: '', role: 'libero' as const },
    ];
    const added: string[] = [];
    const add = ({ number }: { number: string }) => added.push(number) > 0;
    expect(byNumber(players, '07', 'middle', add)).toBe(players[0]);
    expect(byNumber(players, '4', 'middle', add)).toBeNull();
    expect(added).toEqual([]);
    expect(byNumber(players, '17', 'middle', add)).toEqual({ id: '17', number: '17', name: '', role: 'middle' });
    expect(added).toEqual(['17']);
    expect(byNumber(players, '18', 'middle', () => false)).toBeNull();
  });

  it('offers one or two liberos only if there are two', () => {
    const player = (id: string, name: string, role: Player['role']) => ({ id, number: id, name, role });
    const render = (liberos: string[], model: Six) =>
      renderToStaticMarkup(
        createElement(LiberoPanel, {
          team: 'own',
          accent: ACCENT.own,
          six: model,
          typed: null,
          setTyped: () => {},
          canAdd: false,
          liberos: liberos.map((id) => player(id, `Libero ${id}`, 'libero')),
          court: [player('3', 'Cleo', 'middle')],
          phase: 'rec',
          onPhase: () => {},
          onChange: () => {},
          onNumber: () => {},
        }),
      );
    expect(render(['L'], six())).not.toContain('data-libero-option');
    expect(render(['L'], six())).toContain('Cleo');
    expect(render(['L', 'M'], six()).match(/data-libero-option/g)).toHaveLength(2);
    expect(render(['L', 'M'], chooseMode(six(), 'two')).match(/data-libero-option/g)).toHaveLength(4);
    expect(render([], chooseMode(six(), 'none'))).toContain('No libero in roster.');
  });

  it('knows their players from earlier sets if the match has no opponent roster', () => {
    const state = syntheticMatch({ scouted: true, points: 60 });
    expect(knownOpponents(state).map(({ number, role }) => `${number} ${role}`)).toEqual([
      '10 setter',
      '16 outside',
      '5 middle',
      '13 opposite',
      '11 outside',
      '2 middle',
    ]);
    const oppRoster = [{ id: 'a', number: '4', name: 'Zoe', role: 'libero' as const }];
    expect(knownOpponents({ ...state, oppRoster })).toEqual([{ id: '4', number: '4', name: 'Zoe', role: 'libero' }]);
  });
});

describe('IDS-213 set break', () => {
  const afterSet = (scouted: boolean): GameState => {
    for (let points = 38; points < 70; points++) {
      const state = syntheticMatch({ scouted, points });
      if (state.setHistory.length === 1) return state;
    }
    throw new Error('No finished set');
  };
  const render = (state: GameState, initial?: PreparedDraft) =>
    renderToStaticMarkup(
      createElement(SetBreak, {
        state,
        initial,
        onSaveOwn: () => true,
        onSaveOpponent: () => true,
        onSaveOpponentStart: () => true,
        onSaveOpponentRoster: () => true,
        onRoster: () => {},
        onStart: () => {},
        onReopen: () => {},
        report: { onExport: () => {}, onReset: () => {}, resetDisabled: false },
      }),
    );
  const start = (html: string) => html.match(/<button[^>]*data-start-set[^>]*>/)![0];

  it('opens with the finished set and cannot start before both lineups are in', () => {
    const state = afterSet(true);
    const html = render(state);
    expect(html).toContain('data-set-break="break"');
    expect(html).toContain('data-pause="setBreak"');
    expect(html).toContain(`Set 1, ${state.setHistory[0].own}:${state.setHistory[0].opponent}`);
    expect(html).not.toContain('data-start-set');
  });

  it('prefills both lineups of the last set and waits for a confirmation', () => {
    for (const side of ['own', 'opponent'] as const) {
      const html = render(afterSet(true), { side });
      expect(html).toContain(`data-lineup-team="${side}"`);
      expect(html.match(/data-lineup-pos=/g)).toHaveLength(6);
      expect(html).toContain('data-lineup-confirm');
      expect(html).toContain(side === 'own' ? 'data-set-tactics' : 'data-their-tactics');
    }
  });

  it('offers their rotation next to our sheet without scouting and starts without it', () => {
    const state = afterSet(false);
    const html = render(state, { side: 'opponent' });
    expect(html).toContain('data-opponent-rotation-picker');
    expect(html.match(/data-sheet-position=/g)).toHaveLength(6);
    expect(html).toContain('Not confirmed');
    expect(html).not.toContain('data-lineup-team');
    expect(html).not.toContain('data-start-set');
    const ready = render({ ...state, lineups: { ...state.lineups, 2: { ...state.lineups[1], firstServe: 'own' } } });
    expect(start(ready)).not.toContain('disabled=""');
  });

  it('keeps the statistics in view while a position is open', () => {
    const state = afterSet(true);
    const lineup = { ...state.lineups[1], positions: [null, ...state.lineups[1].positions.slice(1)] };
    const html = render({ ...state, lineups: { ...state.lineups, 1: lineup } }, { side: 'own' });
    expect(html).toContain('data-lineup-picker');
    expect(html).toContain('data-set-tactics');
  });

  it('stores an unconfirmed lineup in the format of the earlier screens', () => {
    const draft = chooseMode(six({ ids: ['A', '', '', '', '', ''] }), 'two');
    expect(opponentDraft(draft)).toMatchObject({ lineup: { nums: ['A', '', '', '', '', ''] }, slot: null });
    expect(ownDraft(draft, emptyStartingLineup())).toMatchObject({
      lineup: { positions: ['A', null, null, null, null, null] },
      editor: { libMode: 2 },
    });
  });

  it('keeps a number added on the lineup screen when going back to the match roster', () => {
    const player = { id: 'a', number: '4', name: '', role: 'outside' as const };
    const added = { ...player, id: 'b', number: '17' };
    expect(withAddedPlayers({ roster: [player], selected: ['a'], lineup: null }, [player, added])).toEqual({
      roster: [player, added],
      selected: ['a', 'b'],
      lineup: null,
    });
  });
});
