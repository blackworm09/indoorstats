import { describe, expect, it } from 'vitest';
import type { ScaleCode, StatEvent } from '../../src/types';
import {
  oppCourt, oppPassAttribution,
  oppPassRows, validOppSelection
} from '../../src/opp';
import { makeGame } from '../fixtures/game';

function setup() {
  const state = makeGame();
  state.lineups[1].firstServe = 'own';
  state.oppScout = true;
  state.oppLineups = {
    1: {
      nums: ['1', '2', '3', '4', '5', '6'],
      roles: ['S', 'OH', 'MB', 'OPP', 'OH', 'MB'],
      libero: { mode: 'two', rec: '12', def: '14', replaces: [5] }
    }
  };
  return state;
}

function pass(
  id: string, rating: ScaleCode,
  attribution: Partial<StatEvent> = {}
): StatEvent {
  return {
    kind: 'stat', id, set: 1, playerId: 'A',
    skill: 'serve', grade: 'zero', oppPass: rating,
    point: null, timestamp: 1000, ...attribution
  };
}

describe('IDS-117 opponent libero reception', () => {
  it('attributes the active libero instead of the replaced player', () => {
    const c = oppCourt(setup(), 1);
    expect(c.liberoPos).toBe(6);
    expect(c.liberoNum).toBe('12');
    expect(oppPassAttribution(c, 'libero')).toEqual({
      oppPassNum: '12'
    });
    expect(oppPassAttribution(c, 5)).toEqual({});
    expect(oppPassAttribution(c, 1)).toEqual({
      oppPassSlot: 1, oppPassNum: '2'
    });
  });

  it('does not invent an unknown or ambiguous player identity', () => {
    const c = oppCourt(setup(), 1);
    for (const num of ['', '?', '6']) {
      expect(oppPassAttribution(
        { ...c, liberoNum: num }, 'libero'
      )).toEqual({});
    }
    expect(oppPassAttribution(
      { ...c, liberoPos: null }, 'libero'
    )).toEqual({});
  });

  it('does not transfer the libero selection to another player or phase', () => {
    const c = oppCourt(setup(), 1);
    expect(validOppSelection(c, 'libero', true, '12')).toBe('libero');
    expect(validOppSelection(c, 'libero', true, '14')).toBeNull();
    expect(validOppSelection(c, 'libero', false, '12')).toBeNull();
    expect(validOppSelection(c, 5, true)).toBeNull();
    expect(validOppSelection(c, 1, true)).toBe(1);
    expect(validOppSelection(
      { ...c, liberoPos: null }, 'libero', true, '12'
    )).toBeNull();
  });

  it('includes the libero once in team and individual statistics', () => {
    const state = setup();
    const c = oppCourt(state, 1);

    state.events = [
      pass('a', '+', oppPassAttribution(c, 'libero')),
      pass('b', '#', oppPassAttribution(c, 1)),
      pass('c', '-')
    ];

    for (const rows of [
      oppPassRows(state, 1, c),
      oppPassRows(state, null, c),
      oppPassRows(state, null, null)
    ]) {
      expect(rows.find(r => r.id === 'team')?.n).toBe(3);
      expect(rows.find(r => r.id === '12')?.counts['+']).toBe(1);
      expect(rows.find(r => r.id === '2')?.counts['#']).toBe(1);
      expect(rows.find(r => r.id === '6')).toBeUndefined();
    }
  });

  it('preserves historical slot-based events and both libero numbers', () => {
    const state = setup();
    const c = oppCourt(state, 1);
    state.events = [
      pass('old', '+', { oppPassSlot: 5, oppPassNum: '6' }),
      pass('rec', '+', { oppPassNum: '12' }),
      pass('def', '-', { oppPassNum: '14' }),
      pass('unknown', '=', { oppPassNum: '?' })
    ];

    const rows = oppPassRows(state, 1, c);
    expect(rows.find(r => r.id === 'team')?.n).toBe(4);
    for (const id of ['6', '12', '14']) {
      expect(rows.find(r => r.id === id)?.n).toBe(1);
    }
    expect(rows.find(r => r.id === '?')).toBeUndefined();
  });

  it('retains the single-libero configuration', () => {
    const state = setup();
    state.oppLineups![1].libero.mode = 'one';
    const c = oppCourt(state, 1);
    state.events = [
      pass('rec', '+', oppPassAttribution(c, 'libero'))
    ];
    expect(oppPassRows(state, 1, c)
      .find(r => r.id === '12')?.n).toBe(1);
  });
});
