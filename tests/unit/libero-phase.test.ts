import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { pickPhaseLibero, nextLiberoPhase } from '../../src/domain/lineup/liberoPhase';
import { LineupSheet } from '../../src/features/lineup/Lineup';
import { OppLineupSheet } from '../../src/features/lineup/OppViews';
import { emptyOppLineup } from '../../src/domain/lineup/opponentCourt';
import { emptyStartingLineup } from '../../src/domain/lineup/court';
import type { Player } from '../../src/contracts/lineup';

// IDS-146 UX-01–08: synthetic identities, no persisted or production data.
describe('phase-first libero selection', () => {
  it('assigns defence first and automatically fills reception', () => {
    expect(pickPhaseLibero(['a', 'b'], null, null, 'def', 'a')).toEqual({ rec: 'b', def: 'a' });
  });
  it('assigns reception first independent of roster order', () => {
    expect(pickPhaseLibero(['b', 'a'], null, null, 'rec', 'a')).toEqual({ rec: 'a', def: 'b' });
  });
  it('can reverse a complete pair without a duplicate', () => {
    expect(pickPhaseLibero(['a', 'b'], 'a', 'b', 'rec', 'b')).toEqual({ rec: 'b', def: 'a' });
  });
  it('with three candidates requires the other role to be chosen explicitly', () => {
    const pool = ['a', 'b', 'c'];
    const first = pickPhaseLibero(pool, null, null, 'def', 'b');
    expect(first).toEqual({ rec: null, def: 'b' });
    expect(nextLiberoPhase(first?.rec, first?.def)).toBe('rec');
    expect(pickPhaseLibero(pool, first?.rec, first?.def, 'rec', 'c')).toEqual({ rec: 'c', def: 'b' });
  });
  it('keeps the other valid assignment with more than two candidates', () => {
    expect(pickPhaseLibero(['a', 'b', 'c'], 'a', 'b', 'rec', 'c')).toEqual({ rec: 'c', def: 'b' });
    expect(pickPhaseLibero(['a', 'b', 'c'], 'a', 'b', 'rec', 'b')).toBeNull();
  });
  it('does not assign a missing or non-unique candidate', () => {
    expect(pickPhaseLibero(['a', 'b'], null, null, 'rec', 'x')).toBeNull();
    expect(pickPhaseLibero(['a', 'a'], null, null, 'def', 'a')).toBeNull();
    expect(nextLiberoPhase(null, null)).toBeNull();
    expect(nextLiberoPhase('a', 'b')).toBeNull();
  });
  const players: Player[] = Array.from({ length: 8 }, (_, i) => ({
    id: `p${i}`,
    number: String(i + 1),
    name: `Player ${i + 1}`,
    role: i >= 6 ? 'libero' : 'middle',
  }));
  const initial = { ...emptyStartingLineup(), positions: players.slice(0, 6).map((p) => p.id) };
  const render = (phase: 'rec' | 'def' | null) =>
    renderToStaticMarkup(
      createElement(LineupSheet, {
        players,
        setNum: 1,
        initial,
        onSave: () => {},
        onClose: () => {},
        setup: {
          teamName: 'Synthetic',
          total: 3,
          editor: {
            libMode: 2,
            pendingLibero: null,
            pendingPhase: phase,
            customLiberoReplaces: false,
            pendingLiberoReplaces: [],
          },
        },
      }),
    );
  it('shows phase controls before player choices in a fresh two-libero draft', () => {
    const html = render(null);
    expect(html).toContain('data-libero-role="def"');
    expect(html).toContain('data-libero-role="rec"');
    expect(html).not.toContain('data-libero-pick=');
    expect(html).toContain('#1 Player 1');
  });
  it('shows player choices only after a phase is chosen', () => {
    const html = render('def');
    expect(html).toContain('data-libero-pick="p6"');
    expect(html).toContain('data-libero-pick="p7"');
    expect(html).toMatch(/data-libero-role="def"[^>]*aria-pressed="true"/);
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*data-lineup-go/);
  });
  it('keeps a previously complete own lineup complete and shows both roles', () => {
    const html = renderToStaticMarkup(
      createElement(LineupSheet, {
        players,
        setNum: 2,
        initial: { ...initial, liberoId: 'p6', libero2Id: 'p7', liberoReplaces: ['p0', 'p1'] },
        onSave: () => {},
        onClose: () => {},
      }),
    );
    expect(html).toMatch(/data-libero-pick="p6"[^]*?Receive<\/span>/);
    expect(html).toMatch(/data-libero-pick="p7"[^]*?Defence<\/span>/);
    expect(html).toMatch(/<button(?![^>]*disabled="")[^>]*data-lineup-go/);
  });
  const oppRoster: Player[] = players.map((p, i) => ({
    ...p,
    role: (['setter', 'outside', 'middle', 'opposite', 'outside', 'middle', 'libero', 'libero'] as const)[i],
  }));
  const oppInitial = {
    ...emptyOppLineup(),
    nums: oppRoster.slice(0, 6).map((p) => p.number),
    libero: { mode: 'two' as const, rec: '', def: '', replaces: [2, 5] },
  };
  it('shows opponent phases first with a known roster and shows jersey plus name on court', () => {
    const html = renderToStaticMarkup(
      createElement(OppLineupSheet, {
        setNum: 1,
        initial: oppInitial,
        roster: oppRoster,
        onSave: () => {},
        onClose: () => {},
      }),
    );
    expect(html).toContain('data-libero-role="def"');
    expect(html).toContain('data-libero-role="rec"');
    expect(html).not.toContain('data-libero-pick=');
    expect(html).toContain('#1 Player 1');
  });
  it('keeps the other opponent libero locked only when a third candidate is available', () => {
    const selected = { ...oppInitial, libero: { ...oppInitial.libero, def: '8' } };
    const renderCandidates = (roster: Player[]) =>
      renderToStaticMarkup(
        createElement(OppLineupSheet, {
          setNum: 1,
          initial: selected,
          roster,
          onSave: () => {},
          onClose: () => {},
        }),
      );
    const two = renderCandidates(oppRoster);
    const three = renderCandidates([...oppRoster, { id: 'p8', number: '9', name: '', role: 'libero' }]);
    const buttonFor = (html: string, number: string) =>
      html.match(new RegExp('<button[^>]*data-libero-pick="' + number + '"[^>]*>'))?.[0];
    expect(buttonFor(two, '8')).toBeDefined();
    expect(buttonFor(two, '8')).not.toContain('disabled=""');
    expect(buttonFor(three, '8')).toContain('disabled=""');
    expect(buttonFor(three, '7')).toBeDefined();
    expect(buttonFor(three, '7')).not.toContain('disabled=""');
    expect(buttonFor(three, '9')).toBeDefined();
    expect(buttonFor(three, '9')).not.toContain('disabled=""');
  });
  it('keeps the existing no-roster opponent number entry available', () => {
    const html = renderToStaticMarkup(
      createElement(OppLineupSheet, {
        setNum: 1,
        initial: oppInitial,
        onSave: () => {},
        onClose: () => {},
      }),
    );
    expect(html).not.toContain('data-libero-role=');
    expect(html).toContain('First libero');
  });
});
