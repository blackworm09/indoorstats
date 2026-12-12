import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { RosterEditor } from '../../src/RosterEditor';
import type { Player } from '../../src/types';

const player = (id: string, number: string): Player => ({ id, number, name: id, role: 'outside' });
const render = (players: Player[], selected: string[], statisticIds?: ReadonlySet<string>) =>
  renderToStaticMarkup(createElement(RosterEditor, {
    players, selected, statisticIds, checkboxList: true,
    onChange: () => {}, onAdd: () => {}, onToggle: () => {},
  }));
const rows = (html: string) => Array.from(html.matchAll(/data-roster-row="([^"]+)"/g), m => m[1]);

describe('IDS-125 / IDS-129 full match roster selection', () => {
  it('renders every player in the same numeric order across successive selections', () => {
    const pool = Array.from({ length: 18 }, (_, i) => player(`p${18 - i}`, String(18 - i)));
    const expected = Array.from({ length: 18 }, (_, i) => `p${i + 1}`);
    for (const selection of [[], ['p15'], ['p15', 'p2'], ['p2'], expected.slice(0, 14), expected.slice(0, 15)]) {
      const html = render(pool, selection);
      expect(rows(html)).toEqual(expected);
      expect(html.match(/type="checkbox"/g)).toHaveLength(18);
      expect(html.match(/checked=""/g) ?? []).toHaveLength(selection.length);
    }
  });

  it('reserves the same warning slots before and after a duplicate becomes selected', () => {
    const pool = [player('A', '5'), player('B', '05'), player('C', '8')];
    const before = render(pool, ['A']);
    const after = render(pool, ['A', 'B']);
    expect(rows(before)).toEqual(rows(after));
    for (const id of ['A', 'B']) {
      expect(before).toContain(`id="jersey-${id}" aria-hidden="true"`);
      expect(after).toContain(`id="jersey-${id}" aria-hidden="false"`);
    }
    expect(after).toContain('aria-invalid="true"');
  });

  it('shows statistics only for the provided recorded player ids, including unselected players', () => {
    const pool = [player('A', '5'), player('B', '7')];
    const html = render(pool, ['A'], new Set(['B']));
    expect(html.match(/role="img"/g)).toHaveLength(1);
    expect(html.indexOf('role="img"')).toBeGreaterThan(html.indexOf('data-roster-row="B"'));
    expect(render(pool, ['A'])).not.toContain('role="img"');
  });
});
