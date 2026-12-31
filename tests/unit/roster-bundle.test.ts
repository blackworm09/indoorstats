import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MatchFields } from '../../src/features/roster/MatchFields';
import { Setup } from '../../src/features/setup/Setup';
import { LiveMatchEditor } from '../../src/features/roster/LiveMatchEditor';
import { LineupPlayerCard } from '../../src/features/lineup/LineupPlayerCard';
import { LineupSheet } from '../../src/features/lineup/Lineup';
import { emptyStartingLineup } from '../../src/domain/lineup/court';
import { emptyOppLineup, emptyOppLibero } from '../../src/domain/lineup/opponentCourt';
import { OppLineupSheet } from '../../src/features/lineup/OppViews';
import {
  emptyOpponentDraft,
  newMatchOpponentDraft,
  OpponentMatchRoster,
  OpponentSetupFlow,
  selectedOpponentRoster,
} from '../../src/features/roster/OpponentRosterEditor';
import { TeamManagement } from '../../src/features/teams/TeamManagement';
import { validOpponentRoster } from '../../src/domain/roster/opponentRoster';
import type { OpponentSetupResume, SetupDraft } from '../../src/contracts/resume';
import type { Team, Player } from '../../src/contracts/lineup';
import { makeGame } from '../fixtures/game';

const pool: Player[] = Array.from({ length: 18 }, (_, i) => ({
  id: `source-${i}`,
  number: String(18 - i),
  name: '',
  role: i === 0 ? 'libero' : 'outside',
}));

const ownSetupDraft = (nameDraft: string | null): SetupDraft => ({
  id: 'synthetic-match',
  step: 2,
  pick: 'own',
  scouting: false,
  date: '2026-12-17',
  manualOpponent: 'Synthetic opponent',
  opponentChoice: '',
  newOpponentName: '',
  acceptedNewName: '',
  teamRoster: [],
  pool,
  selected: pool.map((player) => player.id),
  nameDraft,
  opponent: newMatchOpponentDraft(),
  opponentDirty: false,
});

describe('IDS-133 / IDS-134 match setup and opponent draft', () => {
  it('uses the same card content and typography for both teams with long and missing names', () => {
    for (const [side, accent] of [
      ['own', 'primary'],
      ['opponent', 'secondary'],
    ] as const) {
      const render = (name: string) =>
        renderToStaticMarkup(
          createElement(LineupPlayerCard, {
            side,
            number: '18',
            name,
            role: 'middle',
            suggested: true,
            onPick: () => {},
          }),
        );
      const html = render('Käthe Sommerwiesen-Birkenfeld');
      expect(html).toContain('font-display text-lg font-bold');
      expect(html).toContain('data-lineup-suggested="1"');
      expect(html).toContain(`class="shrink-0 text-${accent}">#18`);
      expect(html).toContain(`class="text-${accent}">MB`);
      expect(html).toContain('min-w-0 truncate">Käthe Sommerwiesen-Birkenfeld');
      expect(html).toContain('title="Käthe Sommerwiesen-Birkenfeld"');
      expect(html).toContain('flex min-w-0 items-baseline gap-x-1.5');
      expect(html).toMatch(
        new RegExp(`Käthe Sommerwiesen-Birkenfeld</span></span><span[^>]*><span class="text-${accent}">MB</span>`),
      );
      expect(render('')).not.toContain('min-w-0 truncate');
    }
  });
  it('starts on 1/3 with the default team selected and one free-text opponent field', () => {
    const own: Team = { id: 'default-own', name: 'Same name', players: [], subLimit: 8, isDefault: true };
    const html = renderToStaticMarkup(
      createElement(Setup, {
        teams: [own, { ...own, id: 'saved-opponent', isDefault: false }],
        prepare: () => makeGame(),
        renameTeam: () => true,
        addTeam: () => true,
        onPrepare: () => true,
        onSaveOwn: () => true,
        onSaveOpponent: () => true,
        onSaveOpponentRoster: () => true,
        onClose: () => {},
      }),
    );
    expect(html).toContain('1/3');
    expect(html).toContain('data-team-select="own" data-selected="true"');
    expect(html).toContain('<option value="default-own" selected="">Same name (1)</option>');
    expect(html).toContain('<option value="saved-opponent">Same name (2)</option>');
    expect(html).toContain('Own match roster · Same name');
    expect(html.match(/data-setup-opp/g)).toHaveLength(1);
    expect(html.match(/<select/g)).toHaveLength(1);
    expect(html).toContain('data-match-date-trigger="true"');
    expect(html).not.toContain('data-match-date="true"');
    expect(html).toContain('type="checkbox"');
    expect(html).not.toContain('checked=""');
    expect(html.match(/aria-label="Cancel"/g)).toHaveLength(1);
    const footer = html.match(/<footer[^]*?<\/footer>/)?.[0];
    expect(footer).toMatch(
      /data-action-slot="secondary"[^]*?aria-label="Cancel"[^]*?data-action-slot="primary"[^]*?data-setup-go/,
    );
    expect(footer).not.toContain('Back');
  });

  it('restores a defence-only libero draft and keeps Clear all with the court and Cancel in the footer in setup', () => {
    const players = pool.map((p, index) => (index === 1 ? { ...p, role: 'libero' as const } : p));
    const initial = {
      ...emptyStartingLineup(),
      positions: players.slice(2, 8).map((p) => p.id),
      libero2Id: players[1].id,
      liberoReplaces: [players[5].id],
    };
    const html = renderToStaticMarkup(
      createElement(LineupSheet, {
        players,
        setNum: 1,
        initial,
        onSave: () => {},
        onBackToRoster: () => {},
        onClose: () => {},
        setup: {
          teamName: 'Synthetic team',
          total: 3,
          editor: {
            libMode: 2,
            pendingLibero: null,
            customLiberoReplaces: true,
            pendingLiberoReplaces: [],
          },
        },
      }),
    );
    expect(html).toMatch(/data-libero-pick="source-1"[^]*?Defence<\/span>/);
    expect(html).toMatch(/<section[^]*?data-lineup-clear-all[^]*?<\/section>[^]*?<footer/);
    expect(html.match(/<footer[^]*?<\/footer>/)?.[0]).toMatch(
      /data-action-slot="secondary"[^]*?<button[^>]*aria-label="Cancel"[^]*?data-action-slot="primary"[^]*?data-lineup-go/,
    );
    expect(html).toMatch(/<button[^>]* disabled=""[^>]*data-lineup-go/);
  });

  it('names the opponent on the own-lineup next action and the own team on the opponent-lineup back action', () => {
    const own = renderToStaticMarkup(
      createElement(LineupSheet, {
        players: pool,
        setNum: 1,
        initial: emptyStartingLineup(),
        onSave: () => {},
        onBackToRoster: () => {},
        onClose: () => {},
        setup: { teamName: 'Synthetic own team', total: 5, nextOpponent: 'Synthetic opponent' },
      }),
    );
    const opponent = renderToStaticMarkup(
      createElement(OppLineupSheet, {
        setNum: 1,
        initial: { ...emptyOppLineup(), libero: emptyOppLibero() },
        onSave: () => {},
        onClose: () => {},
        setupTitle: '5/5 · Opponent starting lineup · Synthetic opponent',
        backLabel: 'Own starting lineup',
        backTeamName: 'Synthetic own team',
        onBackToRoster: () => {},
      }),
    );
    expect(own).toContain('Opponent starting lineup · Synthetic opponent');
    expect(opponent).toContain('Own starting lineup · Synthetic own team');
  });

  it('requires an explicit own-team choice when no team is marked as default', () => {
    const html = renderToStaticMarkup(
      createElement(Setup, {
        teams: [{ id: 'own', name: 'Synthetic team', players: [], subLimit: 8 }],
        prepare: () => makeGame(),
        renameTeam: () => true,
        addTeam: () => true,
        onPrepare: () => true,
        onSaveOwn: () => true,
        onSaveOpponent: () => true,
        onSaveOpponentRoster: () => true,
        onClose: () => {},
      }),
    );
    expect(html).toContain('data-team-select="own" data-selected="false"');
    expect(html).toContain('<option value="" disabled="" selected="">Select a team</option>');
  });

  it.each([
    { teamName: '', nameDraft: null },
    { teamName: 'Confirmed team', nameDraft: 'Uncommitted team' },
  ])('does not advance with a missing or uncommitted own-team name (case %#)', ({ teamName, nameDraft }) => {
    const html = renderToStaticMarkup(
      createElement(Setup, {
        teams: [{ id: 'own', name: teamName, players: pool, subLimit: 8, isDefault: true }],
        initial: ownSetupDraft(nameDraft),
        prepare: () => makeGame(),
        renameTeam: () => false,
        addTeam: () => true,
        onPrepare: () => true,
        onSaveOwn: () => true,
        onSaveOpponent: () => true,
        onSaveOpponentRoster: () => true,
        onClose: () => {},
      }),
    );
    const footer = html.match(/<footer[^]*?<\/footer>/)?.[0] ?? '';
    expect(footer).toMatch(/<button(?=[^>]*disabled="")[^>]*>[^]*?Own starting lineup · /);
  });

  it('keeps the selected team name field pinned while its roster scrolls', () => {
    const html = renderToStaticMarkup(
      createElement(TeamManagement, {
        teams: [{ id: 'own', name: 'Synthetic team', players: pool, subLimit: 8, isDefault: true }],
        onSave: () => {},
        onClose: () => {},
        confirmDefault: (_name, change) => change(),
      }),
    );
    expect(html).toMatch(/<div(?=[^>]*data-team-context="true")(?=[^>]*class="[^"]*sticky top-0)[^>]*>/);
    expect(html.match(/aria-label="Team name"/g)).toHaveLength(1);
  });

  it('displays the local date on the setup calendar trigger and keeps the live editing field', () => {
    const props = { opponent: 'Synthetic opponent', date: '2028-02-29', setOpponent: () => {}, setDate: () => {} };
    const setup = renderToStaticMarkup(createElement(MatchFields, { ...props, setup: true }));
    const live = renderToStaticMarkup(createElement(MatchFields, props));
    expect(setup).toContain('Match date · 29 February 2028 · Open calendar');
    expect(setup).not.toContain('<input id=');
    expect(live).toMatch(/<input[^>]*data-match-date="true"[^>]*value="2028-02-29"/);
    expect(live).toContain('aria-label="Open calendar"');
  });

  it.each([14, 15, 18])('keeps opponent checkbox and manual entry usable with %i players', (count) => {
    const render = (draft: ReturnType<typeof newMatchOpponentDraft>) =>
      renderToStaticMarkup(
        createElement(OpponentSetupFlow, {
          setNum: 1,
          draft,
          opponentName: 'Synthetic opponent',
          onChange: () => {},
          onSave: () => {},
          onClose: () => {},
        }),
      );
    const draft = newMatchOpponentDraft(pool);
    const selected = draft.roster.slice(0, count).map((p) => p.id);
    for (const html of [
      render({ ...draft, selected }),
      render({ ...emptyOpponentDraft(), roster: pool.slice(0, count) }),
    ]) {
      expect(html).toMatch(/<button(?![^>]* disabled="")[^>]*data-roster-add[^>]*>/);
      expect(html).toMatch(/<button(?![^>]* disabled="")[^>]*><svg[^>]*lucide-chevron-right/);
      expect(html).not.toContain('Select at most 14 players.');
      if (count > 14) {
        expect(html).toContain(`${count} opponent players · over 14`);
        expect(html.indexOf('over 14')).toBeLessThan(html.indexOf('lucide-chevron-right'));
      } else {
        expect(html).not.toContain('over 14');
      }
    }
  });

  it('restores a paused roster screen independently of its opponent lineup editor (IDS-146 B01)', () => {
    const lineup = emptyOppLineup();
    const draft = { roster: pool, lineup };
    const snapshot: OpponentSetupResume = {
      kind: 'opponent-setup',
      roster: draft,
      lineup: { lineup, slot: 2, number: '', liberoNumber: '', pending: null, phase: null, reapplyReplacements: false },
    };
    const render = (step?: OpponentSetupResume['step']) =>
      renderToStaticMarkup(
        createElement(OpponentSetupFlow, {
          setNum: 1,
          draft,
          initial: { ...snapshot, step },
          opponentName: 'Synthetic opponent',
          onChange: () => {},
          onSave: () => {},
          onClose: () => {},
        }),
      );
    expect(render('roster')).toContain('data-opponent-roster');
    expect(render('roster')).not.toContain('data-opp-lineup');
    for (const html of [render('lineup'), render()]) {
      expect(html).toMatch(/data-opp-pos="3"[^>]+border-2 border-secondary/);
    }
  });

  it.each([12, 14, 18])('preselects all %i copied opponents for the initial match setup (IDS-134 R4)', (count) => {
    const source = pool.slice(0, count);
    const draft = newMatchOpponentDraft(source);
    expect(draft.selected).toEqual(draft.roster.map((player) => player.id));
    expect(selectedOpponentRoster(draft).map((player) => player.number)).toEqual(source.map((player) => player.number));
    expect(validOpponentRoster(selectedOpponentRoster(draft))).toBe(true);
    expect(draft.lineup).toBeNull();
    expect(emptyOpponentDraft()).toEqual({ roster: [], lineup: null });
  });

  it.each([14, 15, 18])('keeps own and opponent manual entry available with %i players (IDS-146)', (count) => {
    const state = {
      ...makeGame(),
      teamName: 'Same name',
      players: pool,
      activeRosterIds: pool.slice(0, count).map((p) => p.id),
      lineups: {},
    };
    const own = renderToStaticMarkup(
      createElement(LiveMatchEditor, {
        state,
        teamPlayers: pool,
        getSavedState: () => state,
        isStorageCurrent: () => true,
        onSave: () => true,
        onClose: () => {},
      }),
    );
    const draft = newMatchOpponentDraft(pool);
    const opponent = renderToStaticMarkup(
      createElement(OpponentSetupFlow, {
        setNum: 1,
        draft: { ...draft, selected: draft.roster.slice(0, count).map((p) => p.id) },
        opponentName: 'Same name',
        onChange: () => {},
        onSave: () => {},
        onClose: () => {},
      }),
    );
    const addButton = (html: string) => html.match(/<button[^>]*data-roster-add[^>]*>/)?.[0];
    expect(own).toContain('Own match roster');
    expect(addButton(own)).toBeDefined();
    expect(addButton(own)).not.toContain(' disabled=""');
    const footer = own.match(/<footer[^]*?<\/footer>/)?.[0];
    expect(footer?.includes(`${count} own players · over 14`)).toBe(count > 14);
    if (count > 14) expect(footer!.indexOf('text-yellow-300')).toBeLessThan(footer!.indexOf('Roster saved'));
    expect(own).not.toContain('data-roster-row-tap');
    expect(opponent).toContain('aria-label="Opponent match roster · Same name"');
    expect(addButton(opponent)).toBeDefined();
    expect(addButton(opponent)).not.toContain(' disabled=""');
  });

  it('copies a full stable checkbox pool but submits only selected players with match-local IDs', () => {
    const draft = newMatchOpponentDraft(pool);
    const selected = draft.roster.slice(1, 7).map((p) => p.id);
    const next = { ...draft, selected };
    expect(selectedOpponentRoster(draft)).toEqual(draft.roster);
    expect(draft.lineup).toBeNull();
    expect(selectedOpponentRoster(next).map((p) => p.number)).toEqual(['17', '16', '15', '14', '13', '12']);
    expect(selectedOpponentRoster(next).every((p) => pool.every((source) => source.id !== p.id))).toBe(true);
    expect(validOpponentRoster(selectedOpponentRoster(next))).toBe(true);
    expect(
      validOpponentRoster(selectedOpponentRoster({ ...next, selected: draft.roster.slice(0, 6).map((p) => p.id) })),
    ).toBe(false);

    const render = (value: typeof draft) =>
      renderToStaticMarkup(
        createElement(OpponentMatchRoster, {
          draft: value,
          opponentName: 'Synthetic opponent',
          setup: { onBack: () => {}, ownTeamName: 'Synthetic own team' },
          onChange: () => {},
          onNext: () => {},
          onClose: () => {},
        }),
      );
    const initial = render(draft);
    const after = render(next);
    const rows = (html: string) => Array.from(html.matchAll(/data-roster-row="([^"]+)"/g), (match) => match[1]);
    expect(after).toContain('3/5');
    expect(after).toMatch(/lucide-chevron-right[^]*?<span[^>]*>Own starting lineup · Synthetic own team<\/span>/);
    expect(after).toMatch(/lucide-chevron-left[^]*?<span[^>]*>Own match roster · Synthetic own team<\/span>/);
    expect(after).toContain('Synthetic opponent');
    expect(after).toContain('Own starting lineup · Synthetic own team');
    expect(rows(initial)).toEqual(draft.roster.map((p) => p.id).reverse());
    expect(rows(after)).toEqual(rows(initial));
    expect(initial.match(/checked=""/g)).toHaveLength(18);
    expect(after.match(/type="checkbox"/g)).toHaveLength(18);
    expect(after.match(/checked=""/g)).toHaveLength(6);
    expect(initial.lastIndexOf('data-roster-row=')).toBeLessThan(initial.indexOf('data-roster-add'));
    expect(initial.indexOf('data-setup-actions')).toBeLessThan(
      initial.indexOf('>Own starting lineup · Synthetic own team</span>'),
    );
    expect(initial.match(/aria-label="Cancel"/g)).toHaveLength(1);
    expect(initial.match(/<footer[^]*?<\/footer>/)?.[0]).toMatch(
      /data-action-slot="secondary"[^]*?aria-label="Cancel"[^]*?data-action-slot="primary"[^]*?lucide-chevron-right/,
    );
  });
});
