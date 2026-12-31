import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LineupSheet } from '../../src/features/lineup/Lineup';
import { OppLineupSheet } from '../../src/features/lineup/OppViews';
import { emptyStartingLineup } from '../../src/domain/lineup/court';
import { emptyOppLineup } from '../../src/domain/lineup/opponentCourt';
import type { OppRole, Player, OpponentRosterPlayer } from '../../src/contracts/lineup';

const roles = ['setter', 'outside', 'middle', 'opposite', 'outside', 'middle'] as const;
const own: Player[] = roles.map((role, i) => ({
  id: 'own-' + (i + 1),
  name: 'Own ' + (i + 1),
  number: String(i + 1),
  role,
}));
const opponents: OpponentRosterPlayer[] = roles.map((role, i) => ({
  id: 'opp-' + (i + 1),
  name: 'Opponent ' + (i + 1),
  number: String(i + 1),
  role,
}));

function suggested(html: string): string[] {
  return [...html.matchAll(/data-lineup-player-card="(?:own|opponent)" data-lineup-suggested="1"[^]*?<\/button>/g)]
    .map((match) => /#(\d+)/.exec(match[0])?.[1] ?? '')
    .sort();
}

// A3.2: independent expected 5:1 role continuation, including both ambiguous variants.
describe('IDS-136 / IDS-174 lineup suggestion boundary', () => {
  it.each([
    [2, 'OH', ['3', '6']],
    [3, 'MB', ['1', '4']],
    [4, 'OPP', ['2', '5']],
  ] as const)('continues from jersey %i (%s) in both editors', (number, role, expected) => {
    const lineup = emptyStartingLineup();
    lineup.positions[0] = own[number - 1].id;
    const ownHtml = renderToStaticMarkup(
      createElement(LineupSheet, {
        players: own,
        setNum: 2,
        initial: lineup,
        onSave: () => {},
        onClose: () => {},
        initialEditor: {
          slot: 2,
          libMode: 0,
          pendingLibero: null,
          customLiberoReplaces: false,
          pendingLiberoReplaces: [],
        },
      }),
    );
    const opponent = emptyOppLineup();
    opponent.nums[0] = String(number);
    opponent.roles[0] = role as OppRole;
    const opponentHtml = renderToStaticMarkup(
      createElement(OppLineupSheet, {
        roster: opponents,
        setNum: 2,
        initial: opponent,
        onSave: () => {},
        onClose: () => {},
        editor: {
          lineup: opponent,
          slot: 1,
          number: '',
          liberoNumber: '',
          pending: null,
          phase: null,
          reapplyReplacements: false,
        },
      }),
    );
    expect(suggested(ownHtml)).toEqual([...expected]);
    expect(suggested(opponentHtml)).toEqual([...expected]);
  });
});
