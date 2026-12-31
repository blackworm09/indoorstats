import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ReportView from '../../src/features/analysis/ReportView';
import type { MatchEvent } from '../../src/contracts/events';
import { expect, it } from 'vitest';
import { withOccurrenceKeys } from '../../src/shared/ui/listKeys';
import {
  attackBreakdown,
  historyLog,
  passRows,
  serveRows,
  setterRows,
  winLoss,
} from '../../src/application/analysis/analysis';
import { attack, makeGame, point } from '../fixtures/game';
import { PlayerTable } from '../../src/features/analysis/QuickPlayerTable';

it('keeps duplicate identities distinct and preserves keys when unrelated items move or are inserted', () => {
  const first = { id: 'legacy', value: 'first' };
  const second = { id: 'legacy', value: 'second' };
  const other = { id: 'other', value: 'other' };
  const original = withOccurrenceKeys([first, other, second], (item) => item.id);
  const changed = withOccurrenceKeys([other, first, { id: 'new', value: 'new' }, second], (item) => item.id);
  expect(new Set(original.map(({ key }) => key)).size).toBe(3);
  expect(new Set(changed.map(({ key }) => key)).size).toBe(4);
  for (const { key, item } of original) {
    expect(changed.find((entry) => entry.item === item)?.key).toBe(key);
  }
});

it('preserves history event identities across filtering and distinguishes repeated alert occurrences', () => {
  const alert = { id: 'synthetic-alert', set: 1, time: 1000, own: 1, opponent: 0, text: 'Synthetic alert' };
  const state = { ...makeGame([point('p1', 'own'), point('p2', 'opponent', 2)]), alertLog: [alert, { ...alert }] };
  const all = historyLog(state, null);
  const firstSet = historyLog(state, 1);
  expect(firstSet).toEqual(all.filter((entry) => entry.set === 1));
  expect(all.filter((entry) => entry.kind === 'point').map((entry) => entry.sourceId)).toEqual([
    'event:1:p1',
    'event:2:p2',
  ]);
  const keys = withOccurrenceKeys(firstSet, (entry) => entry.sourceId);
  expect(keys.filter(({ item }) => item.kind === 'alert')).toHaveLength(2);
  expect(new Set(keys.map(({ key }) => key)).size).toBe(keys.length);
});

it('renders every history event and repeated alert using the existing report presentation', () => {
  const events: MatchEvent[] = [
    point('point', 'own'),
    { ...point('manual', 'opponent'), manual: true },
    { kind: 'scoreCorrection', id: 'correction', set: 1, team: 'own', timestamp: 1000 },
    { ...point('timeout', 'own'), kind: 'timeout' },
    { kind: 'sub', id: 'sub', set: 1, inId: 'B', outId: 'A', counts: true, timestamp: 1000 },
  ];
  const alert = { id: 'synthetic-alert', set: 1, time: 1000, own: 0, opponent: 1, text: 'Repeated synthetic alert' };
  const state = { ...makeGame(events), alertLog: [alert, { ...alert }] };
  const html = renderToStaticMarkup(
    createElement(ReportView, {
      gameState: state,
      onExport: () => {},
      onReset: () => {},
      setFilter: null,
      onSetFilter: () => {},
    }),
  );
  expect(html.match(/data-history=/g)).toHaveLength(7);
  expect(html.match(/Repeated synthetic alert/g)).toHaveLength(2);
});

it('renders all ten statistic cells per player, including empty groups with stable column identities', () => {
  const events: MatchEvent[] = [
    attack('kill', 'kill', 'own'),
    attack('error', 'err', 'opponent'),
    { ...attack('pass-a', 'play'), skill: 'pass', code: '#', grade: 'plus' },
    { ...attack('serve-a', 'play'), skill: 'serve', code: '#', grade: 'plus', point: 'own' },
    { ...attack('pass-b', 'play'), playerId: 'B', skill: 'pass', code: '=', grade: 'minus', point: 'opponent' },
    { ...attack('serve-c', 'play'), playerId: 'C', skill: 'serve', code: '#', grade: 'plus', point: 'own' },
  ];
  const state = makeGame(events);
  const html = renderToStaticMarkup(
    createElement(PlayerTable, {
      gameState: state,
      attacks: attackBreakdown(state, 1),
      passes: passRows(state, 1),
      serves: serveRows(state, 1),
      setters: setterRows(state, 1),
      balance: winLoss(state, 1),
    }),
  );
  expect(html.match(/role="rowheader"/g)).toHaveLength(3);
  expect(html.match(/role="cell"/g)).toHaveLength(30);
  expect(html).toContain('data-wl="-1"');
});
