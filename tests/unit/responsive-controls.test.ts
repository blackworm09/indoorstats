import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { it, expect } from 'vitest';
import { makeGame, attack, point } from '../fixtures/game';
import { ownLiberoTap, opponentLiberoTap } from '../../src/domain/lineup/liberoPhase';
import { isMatchDialogOpen, liveHeaderActions } from '../../src/app/App';
import { attackTone, Dots } from '../../src/features/live/LiveScoutingSidebar';
import { previewPosition, opponentErrorLabel } from '../../src/features/live/RallyView';
import { eligibleCorrection, replacementSlot } from '../../src/features/live/LiveTeamSheet';
import PointHistory from '../../src/features/live/PointHistory';

it('keeps header controls inactive behind dialogs or during preparation', () => {
  const state = {
    tracking: true,
    matchExists: true,
    preparing: false,
    needsOpponentLineup: false,
    matchOver: false,
    serving: true,
    needsLineup: false,
    showConfig: false,
    teamOpen: false,
  };
  expect(liveHeaderActions(state)).toEqual({ team: true, score: true });
  expect(liveHeaderActions({ ...state, showConfig: true }).score).toBe(false);
  expect(liveHeaderActions({ ...state, teamOpen: true }).score).toBe(false);
  expect(liveHeaderActions({ ...state, preparing: true }).team).toBe(false);
  expect(liveHeaderActions({ ...state, needsOpponentLineup: true }).team).toBe(false);
  const modal = {
    config: false,
    tracking: true,
    ending: false,
    matchOver: false,
    showLineup: false,
    showOppLineup: false,
    requiredOpponentEditor: false,
    opponentRosterOpen: false,
  };
  expect(isMatchDialogOpen(modal)).toBe(false);
  for (const key of ['config', 'ending', 'showLineup', 'showOppLineup', 'requiredOpponentEditor', 'opponentRosterOpen'])
    expect(isMatchDialogOpen({ ...modal, [key]: true })).toBe(true);
  expect(isMatchDialogOpen({ ...modal, matchOver: true, showLineup: true })).toBe(false);
  expect(isMatchDialogOpen({ ...modal, tracking: false, ending: true })).toBe(false);
});

it('preserves assigned roles, cancellation and pending replacement for own liberos', () => {
  const pair = { rec: '1', def: '2' },
    pool = ['1', '2'];
  const tap = (id: string) => ownLiberoTap(pair, id, false, null, null, pool);
  expect(tap('1')).toMatchObject({ pair: { rec: null, def: '2' } });
  expect(tap('2')).toMatchObject({ pair: { rec: '1', def: null } });
  expect(tap('3')).toEqual({ kind: 'pending', id: '3' });
  expect(ownLiberoTap(pair, '1', true, null, null, pool)).toMatchObject({ pair: { rec: null, def: null } });
  expect(ownLiberoTap(pair, '2', false, '3', null, pool)).toEqual({ kind: 'pending', id: null });
  expect(ownLiberoTap(pair, '2', false, null, 'rec', pool)).toMatchObject({
    pair: { rec: '2', def: '1' },
    clearPhase: true,
  });
  expect(ownLiberoTap(pair, '3', false, null, 'def', pool)).toBeNull();
});
it('distinguishes opponent role selection from direct number entry', () => {
  const pool = ['7', '8'];
  const tap = (rec: string, def: string, id: string, pending: string | null = null) =>
    opponentLiberoTap({ rec, def }, id, pending, false, null, pool);
  expect(tap('', '', '7')).toEqual({ kind: 'pending', id: '7' });
  expect(tap('', '', '7', '7')).toEqual({ kind: 'pending', id: null });
  expect(tap('7', '', '8')).toMatchObject({ pair: { rec: '7', def: '8' } });
  expect(tap('', '8', '7')).toMatchObject({ pair: { rec: '7', def: '8' } });
  expect(tap('7', '8', '7')).toMatchObject({ pair: { rec: null, def: '8' } });
  expect(tap('7', '8', '8')).toMatchObject({ pair: { rec: '7', def: null } });
  expect(tap('7', '8', '9')).toBeNull();
  const empty = { rec: '', def: '' };
  expect(opponentLiberoTap(empty, '7', null, true, null, pool)).toBeNull();
  expect(opponentLiberoTap(empty, '8', null, true, 'def', pool)).toMatchObject({
    pair: { rec: '7', def: '8' },
    clearPhase: true,
  });
  expect(opponentLiberoTap(empty, '9', null, true, 'def', pool)).toBeNull();
});

it('shows the active libero in the rotation preview and targets the covered player on correction', () => {
  const oc = { posSlot: [1, 0], liberoPos: 1, liberoNum: '9', nums: ['3', '4'], roles: ['S' as const, 'MB' as const] };
  expect(opponentErrorLabel('libero', oc, [{ number: '9', name: ' Test ' }])).toEqual({
    num: '9',
    title: '#9 Test',
    subtitle: 'L \u00b7 P1',
  });
  expect(opponentErrorLabel(0, oc).title).toBe('#3');
  const players = makeGame().players;
  expect(previewPosition('own', 1, players, ['B'], oc)).toMatchObject({ label: '2', libero: false });
  expect(previewPosition('own', 2, players, [], oc).isNumber).toBe(false);
  expect(previewPosition('opponent', 1, players, [], oc)).toMatchObject({ label: '9', libero: true });
  expect(previewPosition('opponent', 2, players, [], oc)).toMatchObject({ label: '3', libero: false });
  expect(replacementSlot('libero', 'setter', 0)).toBe(0);
  expect(replacementSlot('libero', 'libero', 0)).toBe('libero');
  expect(replacementSlot(2, 'outside', 0)).toBe(2);
  const used = new Set(['9']);
  expect(eligibleCorrection({ role: 'libero', number: '9' }, 'libero', used)).toBe(false);
  expect(eligibleCorrection({ role: 'libero', number: '8' }, 'libero', used)).toBe(true);
  expect(eligibleCorrection({ role: 'setter', number: '4' }, 'libero', used, '4')).toBe(false);
  expect(eligibleCorrection({ role: 'outside', number: '3' }, 1, used)).toBe(true);
});

it('keeps form dot colors and the lighter neutral on the dark panel', () => {
  const event = attack('play', 'play');
  const html = renderToStaticMarkup(
    createElement(Dots, {
      list: [
        event,
        { ...event, id: 'pass', skill: 'pass', code: '+' },
        { ...event, id: 'serve', skill: 'serve', code: '=' },
        { ...event, id: 'legacy', skill: 'serve', code: undefined, grade: 'plus' },
      ],
    }),
  );
  expect(html).toContain('data-dots="neu,good,poor,top"');
  for (const color of ['#4A515C', '#6EE7B7', '#9F1239', '#047857']) expect(html).toContain(`bg-[${color}]`);
});

it('keeps attack colors and history visibility for points and timeouts in both layouts', () => {
  expect(attackTone(attack('k', 'kill'))).toBe('top');
  expect(attackTone(attack('e', 'err'))).toBe('poor');
  expect(attackTone(attack('b', 'blk'))).toBe('poor');
  expect(attackTone(attack('p', 'play'))).toBe('neu');
  const events = [
    { kind: 'timeout' as const, id: 'to', team: 'own' as const, set: 1, timestamp: 1 },
    ...Array.from({ length: 7 }, (_, i) => point(String(i), 'own', 1)),
    attack('e', 'err', 'opponent'),
    attack('k', 'kill', 'own'),
  ];
  for (const analysis of [true, false]) {
    const html = renderToStaticMarkup(createElement(PointHistory, { events, set: 1, analysis }));
    expect(html).toContain(analysis ? 'hidden @2xl:flex' : 'hidden lg:flex');
    expect(html).toContain(analysis ? 'hidden @2xl:grid' : 'hidden lg:grid');
    expect(html).toContain('linear-gradient');
  }
});
