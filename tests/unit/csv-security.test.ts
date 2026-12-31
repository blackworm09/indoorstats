// IDS-124 (SEC): CSV cell serialization and formula-injection neutralization.
// Expected cells are written out by hand and read back with an independent
// RFC-4180-style parser, so the tests do not check the helpers against themselves.
import { describe, expect, it } from 'vitest';
import { historyLog } from '../../src/application/analysis/analysis';
import { createMatchCsv } from '../../src/features/export/matchCsv';
import { CSV_TEXT_PREFIX, csvRow, csvText, csvValue } from '../../src/features/export/csvCell';
import type { GameState } from '../../src/contracts/match';
import { attack, makeGame, point } from '../fixtures/game';

/** Minimal independent CSV reader: quoted fields, doubled quotes, LF row ends. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

const one = (serialized: string) => parseCsv(serialized + '\n')[0];

describe('csvText (untrusted free text)', () => {
  it.each([
    ['plain name', 'Anna', 'Anna'],
    ['umlauts and other scripts', 'Jürgen Øst 東京', 'Jürgen Øst 東京'],
    ['empty', '', ''],
    ['comma', 'Müller, Anna', 'Müller, Anna'],
    ['semicolon', 'A;B', 'A;B'],
    ['double quote', 'Anna "Ace" B', 'Anna "Ace" B'],
    ['line break inside', 'line1\nline2', 'line1\nline2'],
    ['jersey number start', '#7 Anna', '#7 Anna'],
    ['minus inside', 'Anna-Lena', 'Anna-Lena'],
  ])('keeps %s as one unchanged cell', (_label, input, expected) => {
    expect(one(csvText(input))).toEqual([expected]);
  });

  it.each([
    ['equals', '=1+1'],
    ['plus', '+1'],
    ['minus', '-1'],
    ['at sign', '@Text'],
    ['full-width equals', '＝1+1'],
    ['full-width plus', '＋1'],
    ['full-width minus', '－1'],
    ['full-width at', '＠Text'],
    ['leading space', ' =1'],
    ['leading tab', '\tAnna'],
    ['leading line break', '\nAnna'],
    ['leading zero-width space', '​=1'],
    ['leading byte order mark', '\uFEFF@x'],
    ['leading no-break space', ' +1'],
  ])('adds the visible prefix for a %s start', (_label, input) => {
    expect(one(csvText(input))).toEqual([`Text: ${input}`]);
    expect(CSV_TEXT_PREFIX).toBe('Text: ');
  });

  it('combines quoting and prefix', () => {
    expect(csvText('=A1,"x"')).toBe('"Text: =A1,""x"""');
  });
});

describe('csvValue (app-computed values)', () => {
  it.each([
    ['-100%', '-100%'],
    ['50% / 4', '50% / 4'],
    ['–', '–'],
    [7, '7'],
    ['Setter', 'Setter'],
  ])('leaves %s unchanged', (input, expected) => {
    expect(csvValue(input)).toBe(expected);
  });

  it('quotes only when a delimiter is inside', () => {
    expect(csvValue('Set1 25-20, Set2 25-19')).toBe('"Set1 25-20, Set2 25-19"');
    expect(one(csvValue('Set1 25-20, Set2 25-19'))).toEqual(['Set1 25-20, Set2 25-19']);
  });

  it('joins a row', () => {
    expect(csvRow('a', '"b,c"', '')).toBe('a,"b,c",\n');
  });
});

describe('createMatchCsv with risky free text', () => {
  const base = makeGame([point('p1', 'opponent'), { ...attack('k1', 'kill', 'own'), timestamp: 2 }]);
  const state: GameState = {
    ...base,
    matchDate: '2026-03-07',
    opponentName: '@Club, "Ost"',
    alertLog: [{ id: 'a', set: 1, time: 3, own: 0, opponent: 1, text: '=1+1, check' }],
  };
  state.players[0] = { ...state.players[0], name: '=1+1', number: '' };
  state.players[1] = { ...state.players[1], name: 'Müller, Anna' };

  const contents = createMatchCsv(state, {
    matchDateLabel: 'Sat, Mar 7, 2026',
    getFallbackFileDate: () => '2026-03-07',
    passing: [],
    serving: [],
    attackPhases: [],
    history: historyLog(state, null),
    alertLabel: 'Alert',
    formatEventTime: () => '18:04:05',
  }).contents;
  const rows = parseCsv(contents.replace(/^\uFEFF/, ''));

  it('keeps the BOM and LF line ends', () => {
    expect(contents.startsWith('\uFEFF')).toBe(true);
    expect(contents.includes('\r')).toBe(false);
  });

  it('writes metadata as single cells', () => {
    expect(rows[0]).toEqual(['Match Date: Sat, Mar 7, 2026']);
    expect(rows[1]).toEqual(['Opponent: @Club, "Ost"']);
    expect(rows[2]).toEqual(['Sets: 0 - 0']);
  });

  it('neutralizes a formula-like player name and keeps every player row at 19 columns', () => {
    const header = rows.findIndex((r) => r[0] === 'Player' && r[1] === 'Role');
    const players = rows.slice(header + 1, header + 1 + state.players.length + 1);
    expect(players.every((r) => r.length === 19)).toBe(true);
    expect(players[0][0]).toBe('Text: =1+1');
    expect(players.some((r) => r[0] === '#2 Müller, Anna')).toBe(true);
    expect(players.at(-1)![0]).toBe('TEAM');
  });

  it('keeps event text whole, including commas, and neutralizes it when needed', () => {
    const header = rows.findIndex((r) => r.join(',') === 'Time,Set,Score,Event');
    const log = rows.slice(header + 1).filter((r) => r.length > 1);
    expect(log.every((r) => r.length === 4)).toBe(true);
    expect(log.some((r) => r[3] === 'Alert: =1+1, check')).toBe(true);
  });

  it('never leaves a cell starting with a formula character', () => {
    for (const r of rows)
      for (const cell of r) {
        if (/^-\d+%$/.test(cell)) continue; // app-computed negative percentages stay numbers
        if (['=', '+', '-'].includes(cell)) continue; // fixed rating-scale column headers, not user input
        expect(cell).not.toMatch(/^[=+@＝＋－＠\t\r]/u);
      }
  });
});
