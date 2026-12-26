import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MatchRosterLimitNotice, RosterEditor } from '../../src/RosterEditor';
import type { Player } from '../../src/types';

const player = (id: string, number: string): Player => ({ id, number, name: id, role: 'outside' });
const render = (
  players: Player[],
  selected: string[],
  statisticIds?: ReadonlySet<string>,
  opponent = false,
  toggleOnRowTap = false,
) => {
  const props = {
    players,
    selected,
    statisticIds,
    checkboxList: true,
    toggleOnRowTap,
    onChange: () => {},
    onAdd: () => {},
    onToggle: () => {},
  };
  return renderToStaticMarkup(createElement(RosterEditor, { ...props, opponent }));
};
const rows = (html: string) => Array.from(html.matchAll(/data-roster-row="([^"]+)"/g), (m) => m[1]);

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

  it.each([false, true])(
    'shows duplicate hints only for active errors and keeps row order (opponent: %s)',
    (opponent) => {
      const pool = [player('A', '5'), player('B', '05'), player('C', '8')];
      const before = render(pool, ['A'], undefined, opponent);
      const after = render(pool, ['A', 'B'], undefined, opponent);
      const resolved = render(pool, ['B'], undefined, opponent);
      expect(rows(before)).toEqual(rows(after));
      expect(rows(resolved)).toEqual(rows(after));
      for (const id of ['A', 'B']) {
        expect(before).not.toContain(`id="jersey-${id}"`);
        expect(after).toContain(`id="jersey-${id}" class="text-xs text-bad">Duplicate jersey number`);
        expect(resolved).not.toContain(`id="jersey-${id}"`);
      }
      expect(after.match(/aria-invalid="true"/g)).toHaveLength(2);
      expect(resolved).not.toContain('aria-invalid="true"');
    },
  );

  it.each([false, true])(
    'links free row space to the same native checkbox only when enabled (opponent: %s)',
    (opponent) => {
      const pool = [player('A', '5'), player('B', '6')];
      const html = render(pool, ['B'], undefined, opponent, true);
      const labels = Array.from(
        html.matchAll(/<label for="([^"]+)" aria-hidden="true" data-roster-row-tap/g),
        (match) => match[1],
      );
      expect(labels).toHaveLength(2);
      expect(new Set(labels).size).toBe(2);
      for (const id of labels) expect(html).toContain(`<input id="${id}" type="checkbox"`);
      expect(html.match(/type="checkbox"/g)).toHaveLength(2);
      expect(html.match(/checked=""/g)).toHaveLength(1);
      expect(html.match(/data-roster-checkbox-target="true"/g)).toHaveLength(2);
      expect(render(pool, ['B'], undefined, opponent)).not.toContain('data-roster-row-tap');
    },
  );

  it('uses the same advisory warning on both sides only from 15 selections', () => {
    const renderNotice = (count: number, own: boolean) =>
      renderToStaticMarkup(createElement(MatchRosterLimitNotice, { count, own }));
    expect(renderNotice(14, true)).toBe('');
    expect(renderNotice(14, false)).toBe('');
    for (const count of [15, 18]) {
      const own = renderNotice(count, true);
      const opponent = renderNotice(count, false);
      expect(own.match(/class="([^"]+)"/)?.[1]).toBe(opponent.match(/class="([^"]+)"/)?.[1]);
      expect(own).toContain(`${count} own players selected. This roster exceeds 14 players.`);
      expect(opponent).toContain(`${count} opponent players selected.`);
      expect(own).toContain('text-yellow-300');
    }
  });

  it('shows statistics only for the provided recorded player ids, including unselected players', () => {
    const pool = [player('A', '5'), player('B', '7')];
    const html = render(pool, ['A'], new Set(['B']));
    expect(html.match(/role="img"/g)).toHaveLength(1);
    expect(html.indexOf('role="img"')).toBeGreaterThan(html.indexOf('data-roster-row="B"'));
    expect(render(pool, ['A'])).not.toContain('role="img"');
  });
});
