import { describe, expect, it } from 'vitest';
import type { ScaleCode, StatEvent } from '../../src/contracts/events';
import {
  oppCourt,
  oppPassAttribution,
  oppPassRows,
  validOppSelection,
  oppReceptionStepKey,
  reconcileOppPick,
  type OppPick,
} from '../../src/domain/lineup/opponentCourt';
import { makeGame } from '../fixtures/game';

function setup() {
  const state = makeGame();
  state.lineups[1].firstServe = 'own';
  state.oppScout = true;
  state.oppLineups = {
    1: {
      nums: ['1', '2', '3', '4', '5', '6'],
      roles: ['S', 'OH', 'MB', 'OPP', 'OH', 'MB'],
      libero: { mode: 'two', rec: '12', def: '14', replaces: [5] },
    },
  };
  return state;
}

function pass(id: string, rating: ScaleCode, attribution: Partial<StatEvent> = {}): StatEvent {
  return {
    kind: 'stat',
    id,
    set: 1,
    playerId: 'A',
    skill: 'serve',
    grade: 'zero',
    oppPass: rating,
    point: null,
    timestamp: 1000,
    ...attribution,
  };
}

describe('IDS-117 opponent libero reception', () => {
  it('attributes the active libero instead of the replaced player', () => {
    const c = oppCourt(setup(), 1);
    expect(c.liberoPos).toBe(6);
    expect(c.liberoNum).toBe('12');
    expect(oppPassAttribution(c, 'libero')).toEqual({
      oppPassNum: '12',
    });
    expect(oppPassAttribution(c, 5)).toEqual({});
    expect(oppPassAttribution(c, 1)).toEqual({
      oppPassSlot: 1,
      oppPassNum: '2',
    });
  });

  it('does not invent an unknown or ambiguous player identity', () => {
    const c = oppCourt(setup(), 1);
    for (const num of ['', '?', '6']) {
      expect(oppPassAttribution({ ...c, liberoNum: num }, 'libero')).toEqual({});
    }
    expect(oppPassAttribution({ ...c, liberoPos: null }, 'libero')).toEqual({});
  });

  it('does not transfer the libero selection to another player or phase', () => {
    const c = oppCourt(setup(), 1);
    expect(validOppSelection(c, 'libero', true, '12')).toBe('libero');
    expect(validOppSelection(c, 'libero', true, '14')).toBeNull();
    expect(validOppSelection(c, 'libero', false, '12')).toBeNull();
    expect(validOppSelection(c, 5, true)).toBeNull();
    expect(validOppSelection(c, 1, true)).toBe(1);
    expect(validOppSelection({ ...c, liberoPos: null }, 'libero', true, '12')).toBeNull();
  });

  it('includes the libero once in team and individual statistics', () => {
    const state = setup();
    const c = oppCourt(state, 1);

    state.events = [
      pass('a', '+', oppPassAttribution(c, 'libero')),
      pass('b', '#', oppPassAttribution(c, 1)),
      pass('c', '-'),
    ];

    for (const rows of [oppPassRows(state, 1, c), oppPassRows(state, null, c), oppPassRows(state, null, null)]) {
      expect(rows.find((r) => r.id === 'team')?.n).toBe(3);
      expect(rows.find((r) => r.id === '12')?.counts['+']).toBe(1);
      expect(rows.find((r) => r.id === '2')?.counts['#']).toBe(1);
      expect(rows.find((r) => r.id === '6')).toBeUndefined();
    }
  });

  it('preserves historical slot-based events and both libero numbers', () => {
    const state = setup();
    const c = oppCourt(state, 1);
    state.events = [
      pass('old', '+', { oppPassSlot: 5, oppPassNum: '6' }),
      pass('rec', '+', { oppPassNum: '12' }),
      pass('def', '-', { oppPassNum: '14' }),
      pass('unknown', '=', { oppPassNum: '?' }),
    ];

    const rows = oppPassRows(state, 1, c);
    expect(rows.find((r) => r.id === 'team')?.n).toBe(4);
    for (const id of ['6', '12', '14']) {
      expect(rows.find((r) => r.id === id)?.n).toBe(1);
    }
    expect(rows.find((r) => r.id === '?')).toBeUndefined();
  });

  it('retains the single-libero configuration', () => {
    const state = setup();
    state.oppLineups![1].libero.mode = 'one';
    const c = oppCourt(state, 1);
    state.events = [pass('rec', '+', oppPassAttribution(c, 'libero'))];
    expect(oppPassRows(state, 1, c).find((r) => r.id === '12')?.n).toBe(1);
  });
});

describe('IDS-117 R9 selection lifecycle', () => {
  const liberoPick: OppPick = {
    key: 'reception-a',
    slot: 'libero',
    receiving: true,
    num: '12',
  };

  it('does not restore a discarded pick after a libero change and undo', () => {
    const state = setup();
    let pick: OppPick | null = { ...liberoPick };

    pick = reconcileOppPick(oppCourt(state, 1), pick, 'reception-a', true);
    expect(pick?.num).toBe('12');

    state.events = [
      {
        kind: 'oppLibero',
        id: 'change',
        set: 1,
        libero: { mode: 'two', rec: '14', def: '12', replaces: [5] },
        timestamp: 1000,
      },
    ];

    expect(oppCourt(state, 1).liberoNum).toBe('14');

    pick = reconcileOppPick(oppCourt(state, 1), pick, 'reception-a', true);
    expect(pick).toBeNull();

    state.events = [];
    expect(oppCourt(state, 1).liberoNum).toBe('12');

    pick = reconcileOppPick(oppCourt(state, 1), pick, 'reception-a', true);
    expect(pick).toBeNull();
    expect(oppPassAttribution(oppCourt(state, 1), null)).toEqual({});
  });

  it('does not restore reception selection after leaving and returning to a step', () => {
    const c = oppCourt(setup(), 1);
    let pick: OppPick | null = { ...liberoPick };

    pick = reconcileOppPick(c, pick, 'attack-b', false);
    expect(pick).toBeNull();

    pick = reconcileOppPick(c, pick, 'reception-a', true);
    expect(pick).toBeNull();

    // Explicitly selecting again is allowed.
    expect(reconcileOppPick(c, { ...liberoPick }, 'reception-a', true)?.num).toBe('12');
  });

  it('preserves valid libero selection during rotation but never restores a discarded pick', () => {
    const state = setup();
    const initialKey = oppReceptionStepKey(state, 1);
    let pick: OppPick | null = {
      ...liberoPick,
      key: initialKey,
    };

    const reconcile = () => {
      pick = reconcileOppPick(oppCourt(state, 1), pick, oppReceptionStepKey(state, 1), true);
    };

    state.events.push({
      kind: 'oppRotate',
      id: 'r1',
      set: 1,
      delta: 1,
      timestamp: 1000,
    });

    expect(oppCourt(state, 1).liberoPos).toBe(5);
    expect(oppReceptionStepKey(state, 1)).toBe(initialKey);

    reconcile();
    expect(pick?.num).toBe('12');
    expect(oppPassAttribution(oppCourt(state, 1), pick?.slot ?? null)).toEqual({ oppPassNum: '12' });

    state.events.push({
      kind: 'oppRotate',
      id: 'r2',
      set: 1,
      delta: 1,
      timestamp: 2000,
    });

    expect(oppCourt(state, 1).liberoPos).toBeNull();
    reconcile();
    expect(pick).toBeNull();

    const removed = state.events.pop()!;
    expect(oppCourt(state, 1).liberoPos).toBe(5);
    reconcile();
    expect(pick).toBeNull();

    // Redo and another Undo must not restore selection.
    state.events.push(removed);
    reconcile();
    expect(pick).toBeNull();

    state.events.pop();
    reconcile();
    expect(pick).toBeNull();

    // An explicit new selection is allowed.
    pick = { ...liberoPick, key: oppReceptionStepKey(state, 1) };
    reconcile();
    expect(pick?.num).toBe('12');
  });

  it('discards a regular reception pick when a libero replaces that player', () => {
    const state = setup();
    let pick: OppPick | null = {
      key: 'reception-a',
      slot: 4,
      receiving: true,
      num: '5',
    };

    const c = oppCourt(state, 1);
    expect(reconcileOppPick(c, pick, 'reception-a', true)).toBe(pick);

    state.events = [
      {
        kind: 'oppLibero',
        id: 'replace',
        set: 1,
        libero: { mode: 'one', rec: '12', def: '', replaces: [4] },
        timestamp: 1000,
      },
    ];

    expect(oppCourt(state, 1).liberoPos).toBe(5);
    pick = reconcileOppPick(oppCourt(state, 1), pick, 'reception-a', true);
    expect(pick).toBeNull();

    state.events = [];
    expect(reconcileOppPick(oppCourt(state, 1), pick, 'reception-a', true)).toBeNull();
  });

  it('preserves attack selection semantics', () => {
    const c = oppCourt(setup(), 1);
    const attackPick: OppPick = {
      key: 'attack-a',
      slot: 1,
      receiving: false,
      num: '2',
    };

    expect(reconcileOppPick(c, attackPick, 'attack-a', false)).toBe(attackPick);
  });

  it('counts duplicate libero numbers only for the team', () => {
    const state = setup();
    state.oppLineups![1].libero.def = '12';
    const c = oppCourt(state, 1);

    expect(oppPassAttribution(c, 'libero')).toEqual({});

    state.events = [pass('duplicate', '+', oppPassAttribution(c, 'libero'))];

    for (const rows of [oppPassRows(state, 1, c), oppPassRows(state, null, null)]) {
      expect(rows).toHaveLength(1);
      expect(rows[0].id).toBe('team');
      expect(rows[0].n).toBe(1);
      expect(rows[0].counts['+']).toBe(1);
    }
  });

  it('ignores the unused defence number in single-libero mode', () => {
    const state = setup();
    state.oppLineups![1].libero.mode = 'one';
    state.oppLineups![1].libero.def = '12';

    expect(oppPassAttribution(oppCourt(state, 1), 'libero')).toEqual({ oppPassNum: '12' });
  });

  it('preserves set filters and historical match export aggregation', () => {
    const state = setup();
    const c = oppCourt(state, 1);

    state.events = [
      pass('s1', '+', { oppPassNum: '12' }),
      pass('s2', '-', { set: 2, oppPassNum: '12' }),
      pass('old', '#', { set: 2, oppPassNum: '18' }),
    ];

    const setRows = oppPassRows(state, 1, c);
    expect(setRows.find((r) => r.id === 'team')?.n).toBe(1);
    expect(setRows.find((r) => r.id === '12')?.n).toBe(1);

    const matchRows = oppPassRows(state, null, c);
    expect(matchRows.find((r) => r.id === 'team')?.n).toBe(3);
    expect(matchRows.find((r) => r.id === '12')?.n).toBe(2);

    const exportRows = oppPassRows(state, null, null);
    expect(exportRows.find((r) => r.id === 'team')?.n).toBe(3);
    expect(exportRows.find((r) => r.id === '12')?.counts['+']).toBe(1);
    expect(exportRows.find((r) => r.id === '12')?.counts['-']).toBe(1);
    expect(exportRows.find((r) => r.id === '18')?.counts['#']).toBe(1);
  });
});

describe('IDS-117 R11 reception step identity', () => {
  it('preserves a regular reception pick across rotation and undo', () => {
    const state = setup();
    const original: OppPick = {
      key: oppReceptionStepKey(state, 1),
      slot: 1,
      receiving: true,
      num: '2',
    };

    let pick: OppPick | null = original;
    const oldPosition = oppCourt(state, 1).posSlot.indexOf(1);

    state.events.push({
      kind: 'oppRotate',
      id: 'rotate',
      set: 1,
      delta: 1,
      timestamp: 1000,
    });

    const rotated = oppCourt(state, 1);
    expect(rotated.posSlot.indexOf(1)).not.toBe(oldPosition);

    pick = reconcileOppPick(rotated, pick, oppReceptionStepKey(state, 1), true);
    expect(pick).toBe(original);

    state.events.pop();

    pick = reconcileOppPick(oppCourt(state, 1), pick, oppReceptionStepKey(state, 1), true);
    expect(pick).toBe(original);
  });

  it('discards reception selection for a new rally even when our serve continues', () => {
    const state = setup();
    const initialKey = oppReceptionStepKey(state, 1);
    let pick: OppPick | null = {
      key: initialKey,
      slot: 'libero',
      receiving: true,
      num: '12',
    };

    state.events.push({
      kind: 'point',
      id: 'new-point',
      set: 1,
      team: 'own',
      timestamp: 1000,
    });

    expect(oppCourt(state, 1).serving).toBe('own');
    expect(oppReceptionStepKey(state, 1)).not.toBe(initialKey);

    pick = reconcileOppPick(oppCourt(state, 1), pick, oppReceptionStepKey(state, 1), true);
    expect(pick).toBeNull();

    const point = state.events.pop()!;
    expect(oppReceptionStepKey(state, 1)).toBe(initialKey);

    pick = reconcileOppPick(oppCourt(state, 1), pick, oppReceptionStepKey(state, 1), true);
    expect(pick).toBeNull();

    state.events.push(point);

    pick = reconcileOppPick(oppCourt(state, 1), pick, oppReceptionStepKey(state, 1), true);
    expect(pick).toBeNull();
  });

  it('preserves stored reception across rotation but discards it on a phase change', () => {
    const state = setup();
    const freshKey = oppReceptionStepKey(state, 1);

    state.pending = {
      id: 'stored-rally',
      set: 1,
      servingTeam: 'own',
      step: 'our_serve',
      actions: [],
      history: [],
    };

    const storedKey = oppReceptionStepKey(state, 1);
    expect(storedKey).not.toBe(freshKey);

    let pick: OppPick | null = {
      key: storedKey,
      slot: 'libero',
      receiving: true,
      num: '12',
    };

    state.events.push({
      kind: 'oppRotate',
      id: 'rotate',
      set: 1,
      delta: 1,
      timestamp: 1000,
    });

    expect(oppReceptionStepKey(state, 1)).toBe(storedKey);

    pick = reconcileOppPick(oppCourt(state, 1), pick, oppReceptionStepKey(state, 1), true);
    expect(pick?.num).toBe('12');

    const before = state.pending;

    state.pending = {
      ...before,
      step: 'opp_attack',
      actions: [pass('received', '+')],
      history: [{ step: 'our_serve', actionCount: 0 }],
    };

    const attackKey = 'stored-rally-opp_attack-1-1';

    pick = reconcileOppPick(oppCourt(state, 1), pick, attackKey, false);
    expect(pick).toBeNull();

    state.pending = before;

    pick = reconcileOppPick(oppCourt(state, 1), pick, oppReceptionStepKey(state, 1), true);
    expect(pick).toBeNull();
  });
});

describe('IDS-8 RV-B01 attack selection identity', () => {
  const attackPick: OppPick = {
    key: 'attack-a',
    slot: 4,
    receiving: false,
    num: '5',
  };

  it('discards an attacker after substitution and does not restore the pick', () => {
    const state = setup();
    let pick: OppPick | null = { ...attackPick };

    expect(reconcileOppPick(oppCourt(state, 1), pick, 'attack-a', false)).toBe(pick);

    const change = {
      kind: 'oppSub' as const,
      id: 'change',
      set: 1,
      slot: 4,
      num: '18',
      role: 'OH' as const,
      timestamp: 1000,
    };

    state.events.push(change);
    expect(oppCourt(state, 1).nums[4]).toBe('18');

    pick = reconcileOppPick(oppCourt(state, 1), pick, 'attack-a', false);
    expect(pick).toBeNull();

    // Undo, Redo and a later return must not revive the pick.
    state.events.pop();
    expect(oppCourt(state, 1).nums[4]).toBe('5');
    pick = reconcileOppPick(oppCourt(state, 1), pick, 'attack-a', false);
    expect(pick).toBeNull();

    state.events.push(change);
    pick = reconcileOppPick(oppCourt(state, 1), pick, 'attack-a', false);
    expect(pick).toBeNull();

    state.events.push({
      ...change,
      id: 'return',
      num: '5',
      timestamp: 2000,
    });
    expect(reconcileOppPick(oppCourt(state, 1), pick, 'attack-a', false)).toBeNull();

    expect(reconcileOppPick(oppCourt(state, 1), attackPick, 'attack-a', false)).toBe(attackPick);
  });

  it('preserves a valid attacker across rotation and unrelated substitution', () => {
    const state = setup();

    state.events.push(
      {
        kind: 'oppRotate',
        id: 'rotation',
        set: 1,
        delta: 1,
        timestamp: 1000,
      },
      {
        kind: 'oppSub',
        id: 'other',
        set: 1,
        slot: 1,
        num: '19',
        role: 'OH',
        timestamp: 2000,
      },
    );

    const c = oppCourt(state, 1);
    expect(c.posSlot).toEqual([1, 2, 3, 4, 5, 0]);
    expect(c.nums[4]).toBe('5');

    expect(reconcileOppPick(c, attackPick, 'attack-a', false)).toBe(attackPick);
  });

  it('discards an attacker covered by a libero after rotation', () => {
    const state = setup();
    state.oppLineups![1].libero.replaces = [4];

    state.events.push({
      kind: 'oppRotate',
      id: 'forward',
      set: 1,
      delta: 1,
      timestamp: 1000,
    });

    let pick: OppPick | null = { ...attackPick };
    expect(reconcileOppPick(oppCourt(state, 1), pick, 'attack-a', false)).toBe(pick);

    state.events.push({
      kind: 'oppRotate',
      id: 'back',
      set: 1,
      delta: -1,
      timestamp: 2000,
    });

    const c = oppCourt(state, 1);
    expect(c.liberoPos).toBe(5);
    expect(validOppSelection(c, 4, false)).toBeNull();

    pick = reconcileOppPick(c, pick, 'attack-a', false);
    expect(pick).toBeNull();

    state.events.pop();
    expect(reconcileOppPick(oppCourt(state, 1), pick, 'attack-a', false)).toBeNull();
  });

  it('discards the pick on a step or selection-context change', () => {
    const c = oppCourt(setup(), 1);

    expect(reconcileOppPick(c, attackPick, 'attack-b', false)).toBeNull();

    expect(reconcileOppPick(c, attackPick, 'attack-a', true)).toBeNull();
  });

  it('rejects invalid attack slots and active liberos', () => {
    const c = oppCourt(setup(), 1);

    expect(validOppSelection(c, 5, false)).toBeNull();
    expect(validOppSelection(c, 99, false)).toBeNull();
    expect(validOppSelection(c, 'libero', false, '12')).toBeNull();

    expect(validOppSelection({ ...c, has: false }, 4, false)).toBeNull();

    expect(validOppSelection(c, 4, false)).toBe(4);
  });
});
