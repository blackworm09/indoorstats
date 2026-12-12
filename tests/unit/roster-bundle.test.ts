import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Setup } from '../../src/Home';
import { newMatchOpponentDraft, OpponentSetupFlow, selectedOpponentRoster } from '../../src/OpponentRosterEditor';
import { validOpponentRoster } from '../../src/opponentRoster';
import { t } from '../../src/i18n';
import type { Team } from '../../src/storage';
import type { Player } from '../../src/types';
import { makeGame } from '../fixtures/game';

const pool: Player[] = Array.from({ length: 18 }, (_, i) => ({
  id: `source-${i}`, number: String(18 - i), name: '', role: i === 0 ? 'libero' : 'outside',
}));

describe('IDS-133 / IDS-134 match setup and opponent draft', () => {
  it('starts on 1/3 and distinguishes saved teams by ID even when their names match', () => {
    const own: Team = { id: 'default-own', name: 'Same name', players: [], subLimit: 8, isDefault: true };
    const html = renderToStaticMarkup(createElement(Setup, {
      teams: [own, { ...own, id: 'saved-opponent', isDefault: false }],
      prepare: () => makeGame(), renameTeam: () => true, onStart: () => true, onClose: () => {},
    }));
    expect(html).toContain('1/3');
    expect(html).toContain('aria-pressed="true" data-setup-team="Same name"');
    expect(html).toContain('<option value="saved-opponent">Same name (2)</option>');
    expect(html).not.toContain('<option value="default-own">');
    expect(html).toContain(t('Enter opponent manually'));
    expect(html).toContain('type="checkbox"');
    expect(html).not.toContain('checked=""');
  });

  it('copies a full stable checkbox pool but submits only selected players with match-local IDs', () => {
    const draft = newMatchOpponentDraft(pool);
    const selected = draft.roster.slice(1, 7).map(p => p.id);
    const next = { ...draft, selected };
    expect(selectedOpponentRoster(draft)).toEqual([]);
    expect(draft.lineup).toBeNull();
    expect(selectedOpponentRoster(next).map(p => p.number)).toEqual(['17', '16', '15', '14', '13', '12']);
    expect(selectedOpponentRoster(next).every(p => pool.every(source => source.id !== p.id))).toBe(true);
    expect(validOpponentRoster(selectedOpponentRoster(next))).toBe(true);
    expect(validOpponentRoster(selectedOpponentRoster({ ...next, selected: draft.roster.slice(0, 6).map(p => p.id) }))).toBe(false);

    const render = (value: typeof draft) => renderToStaticMarkup(createElement(OpponentSetupFlow, {
      setNum: 1, draft: value, opponentName: 'Synthetic opponent', onBack: () => {},
      onChange: () => {}, onSave: () => {}, onClose: () => {},
    }));
    const initial = render(draft);
    const after = render(next);
    const rows = (html: string) => Array.from(html.matchAll(/data-roster-row="([^"]+)"/g), match => match[1]);
    expect(after).toContain('4/5');
    expect(after).toContain('Synthetic opponent');
    expect(rows(initial)).toEqual(draft.roster.map(p => p.id).reverse());
    expect(rows(after)).toEqual(rows(initial));
    expect(after.match(/type="checkbox"/g)).toHaveLength(18);
    expect(after.match(/checked=""/g)).toHaveLength(6);
  });
});
