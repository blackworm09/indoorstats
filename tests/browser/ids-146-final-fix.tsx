import { flushSync } from 'react-dom';
import type { GameState } from '../../src/types';
import {
  MATCH,
  memory,
  mount,
  expect,
  equal,
  visible,
  click,
  tick,
  settle,
  analysis,
  withResume,
  running,
  stored,
  setFailWrites,
  result,
  createResumeHarness,
} from './ids146ResumeHarness';

class FinalDefect extends Error {}

async function main() {
  const harness = await createResumeHarness((error) => error instanceof FinalDefect);
  const {
    reload,
    start,
    resume,
    resumeLocation,
    checkReview,
    check,
    rosterDialog,
    openRoster,
    leaveRoster,
    requireCleanLive,
    requireDraft,
    changeOpponent,
    resumeArchive,
    openSavedAnalysis,
    closeRoster,
    analysisHome,
    assertPreserved,
    requireRosterValue,
    seedPausedRoster,
  } = harness;
  try {
    // FINAL-FIX: assertions use synthetic confirmed values, not the save planner.
    function confirmedState(): GameState {
      const base = running();
      return {
        ...base,
        teamName: 'Synthetic team',
        players: base.players.map((p, i) => ({ ...p, slot: i + 1 })),
        activeRosterIds: base.players.map((p) => p.id),
        templateLineup: base.lineups[1],
        lastRally: null,
        alertLog: [],
      };
    }

    function sameConfirmed(before: GameState) {
      const after = stored();
      const fields: (keyof GameState)[] = [
        'matchId',
        'teamId',
        'teamName',
        'players',
        'activeRosterIds',
        'opponentName',
        'matchDate',
        'subLimit',
        'autoScore',
        'mode',
        'events',
        'sets',
        'setHistory',
        'lineups',
        'templateLineup',
        'pending',
        'lastRally',
        'oppScout',
        'oppRoster',
        'oppLineups',
        'alertLog',
      ];
      for (const field of fields) equal(after[field], before[field], 'Confirmed field changed: ' + field);
    }

    function rowFor(id: string) {
      return rosterDialog + ' [data-roster-row="' + CSS.escape(id) + '"]';
    }
    function rosterDone() {
      click(rosterDialog + ' footer button:last-child');
    }
    function decision(kind: string) {
      return '[data-roster-decision="' + kind + '"]';
    }
    async function expectRevertPrompt() {
      rosterDone();
      await tick();
      await settle();
      if (
        !visible(decision('revert-inputs')) &&
        visible(rosterDialog) &&
        !visible('[aria-labelledby="roster-confirmation-title"]')
      ) {
        throw new FinalDefect('Done trapped an unchanged confirmed roster with raw draft input');
      }
      expect(visible(decision('revert-inputs')), 'Missing targeted completion confirmation');
    }
    async function chooseDecision(kind: string, accept: boolean) {
      click(decision(kind) + ' button:' + (accept ? 'last-child' : 'first-child'));
      await tick();
      await settle();
    }
    async function addDraftPlayer(before: GameState, selected: boolean) {
      click(rosterDialog + ' [data-roster-add]');
      await tick();
      const row = [...mount.querySelectorAll<HTMLElement>(rosterDialog + ' [data-roster-row]')].find(
        (el) => !before.players.some((p) => p.id === el.dataset.rosterRow),
      );
      expect(row?.dataset.rosterRow, 'New draft row missing');
      const id = row.dataset.rosterRow;
      const checkbox = row.querySelector<HTMLInputElement>('input[type=checkbox]');
      const number = row.querySelector<HTMLInputElement>('[data-roster-number]');
      expect(checkbox?.checked && number?.value === '', 'New invalid selected player not created');
      if (!selected) {
        flushSync(() => checkbox.click());
        await tick();
      }
      expect(checkbox.checked === selected, 'Draft selection not changed');
      return id;
    }
    async function removeDraft(id: string, classifyMissing = false) {
      const selector = rowFor(id) + ' [data-roster-remove]';
      if (!visible(selector) && visible(rowFor(id)) && classifyMissing)
        throw new FinalDefect('No targeted removal for exclusively unconfirmed player');
      click(selector);
      await tick();
      expect(visible(decision('remove-draft')), 'Missing draft-only removal confirmation');
      await chooseDecision('remove-draft', false);
      expect(visible(rowFor(id)), 'Cancel removed the player');
      click(selector);
      await tick();
      await chooseDecision('remove-draft', true);
      expect(!visible(rowFor(id)), 'Unconfirmed row was not removed');
    }
    function assertNoRemovalForConfirmed(before: GameState) {
      for (const p of before.players)
        expect(
          !visible(rowFor(p.id) + ' [data-roster-remove]'),
          'Confirmed identity exposed to draft removal: ' + p.id,
        );
    }
    function quickClose(lang: 'en' | 'de') {
      return 'div[class~="z-[150]"] button[aria-label="' + (lang === 'de' ? 'Schließen' : 'Close') + '"]';
    }
    function pausedQuick(before: GameState, fromAnalysis = false): GameState {
      const selection = {
        own: { key: 'standby-1-1-opp_serve-0-0', id: 'A' },
        opponent: null,
        editor: { kind: 'quick' as const, playerId: 'A' },
      };
      return withResume(
        before,
        fromAnalysis
          ? { ...analysis('detail', 1), selection }
          : { page: 'live', selection, analysis: analysis('detail', 1) },
      );
    }
    function savedRallyEditor() {
      const saved = resumeLocation(stored());
      return saved?.page === 'live' || saved?.page === 'analysis' ? saved.selection?.editor : undefined;
    }
    function expectConsumed() {
      if (savedRallyEditor()) throw new FinalDefect('Explicitly closed rally editor is still persisted');
    }
    async function closeQuick(lang: 'en' | 'de') {
      click(quickClose(lang));
      await tick();
      await settle();
    }
    function expectEditableRoster() {
      const plus = visible(rosterDialog + ' button[aria-label="+"]');
      expect(plus instanceof HTMLButtonElement, 'Roster control missing');
      expect(!plus.matches(':disabled'), 'A consumed editor still protects Team');
    }
    function opponentFixture(kind: 'opponent-sub' | 'opponent-libero' | 'opponent-change') {
      const base = confirmedState();
      const roles = ['setter', 'outside', 'middle', 'opposite', 'outside', 'middle'] as const;
      const lineup: NonNullable<GameState['oppLineups']>[number] = {
        nums: ['1', '2', '3', '4', '5', '6'],
        roles: ['S', 'OH', 'MB', 'OPP', 'OH', 'MB'],
        libero: { mode: 'none', rec: '', def: '', replaces: [] },
      };
      const before: GameState = {
        ...base,
        oppScout: true,
        oppLineups: { 1: lineup },
        ...(kind === 'opponent-change'
          ? {
              oppRoster: roles.map((role, i) => ({
                id: 'opp-' + i,
                number: String(i + 1),
                name: 'Synthetic opponent ' + i,
                role,
              })),
            }
          : {}),
      };
      const editor: import('../../src/types').RallyEditor =
        kind === 'opponent-sub'
          ? { kind, slot: 0, number: '99', role: 'S' }
          : kind === 'opponent-libero'
            ? { kind, libero: lineup.libero, field: 'rec', number: '99' }
            : { kind, target: 0, adding: { id: 'opp-draft', number: '', name: '', role: 'outside' } };
      return {
        before,
        paused: withResume(before, {
          page: 'live',
          selection: {
            own: { key: 'synthetic', id: 'A' },
            opponent: null,
            editor,
          },
        }),
      };
    }

    for (const lang of ['en', 'de'] as const) {
      await check(`${lang} B08 deselected draft player -> Home/Reload/Archive -> Done`, true, async () => {
        const before = confirmedState();
        await start(lang, before);
        await resume();
        await openRoster();
        const id = await addDraftPlayer(before, false);
        await leaveRoster();
        const saved = requireDraft();
        expect(
          saved.players.some((p) => p.id === id && p.number === '') && !saved.selected.includes(id),
          'Initial raw draft missing',
        );
        sameConfirmed(before);
        await reload();
        await resume();
        expect(visible(rowFor(id)), 'Unselected draft row not restored');
        await expectRevertPrompt();
        await chooseDecision('revert-inputs', false);
        expect(visible(rowFor(id)), 'Cancel lost the draft row');
        await leaveRoster();
        const archived = stored();
        await resumeArchive(lang, archived);
        expect(visible(rowFor(id)), 'Archived draft row not restored');
        assertNoRemovalForConfirmed(before);
        await removeDraft(id);
        // The targeted draft edit has not changed the confirmed player registry.
        sameConfirmed(before);
        const bytes = memory.get(MATCH);
        try {
          setFailWrites(true);
          rosterDone();
          await tick();
          await settle();
          expect(visible(rosterDialog), 'Failed completion closed roster');
          equal(memory.get(MATCH), bytes, 'Failed completion modified stored match');
        } finally {
          setFailWrites(false);
        }
        click('[aria-labelledby="app-confirm-message"] button:last-child');
        await tick();
        rosterDone();
        await tick();
        await settle();
        expect(!visible(rosterDialog), 'Done still blocked after targeted removal');
        await analysisHome();
        await reload();
        await resume();
        requireCleanLive();
        expect(
          stored().archivedMatches?.some((m) => m.id === 'B'),
          'Other match lost',
        );
        sameConfirmed(before);
      });

      await check(`${lang} B08 raw opponent whitespace can be consciously abandoned`, true, async () => {
        const before = confirmedState();
        await start(lang, before);
        await resume();
        await openRoster();
        changeOpponent(before.opponentName + ' ');
        await leaveRoster();
        equal(requireDraft().opponent, before.opponentName + ' ', 'Raw input was not paused');
        await reload();
        await resume();
        await expectRevertPrompt();
        await chooseDecision('revert-inputs', false);
        requireRosterValue(before.opponentName + ' ');
        await expectRevertPrompt();
        await chooseDecision('revert-inputs', true);
        expect(!visible(rosterDialog), 'Conscious completion did not close roster');
        await analysisHome();
        await reload();
        await resume();
        requireCleanLive();
        sameConfirmed(before);
      });

      await check(`${lang} B08 inactive registered identity cannot be deleted`, true, async () => {
        const base = confirmedState();
        const bench = { id: 'G', name: 'Registered G', number: '77', role: 'outside' as const, slot: 7 };
        const before = { ...base, players: [...base.players, bench] };
        const draft = {
          players: before.players.map((p) => (p.id === 'G' ? { ...p, name: 'Unapplied G' } : p)),
          selected: [...base.activeRosterIds!],
          opponent: before.opponentName,
          date: before.matchDate,
          subLimit: before.subLimit,
        };
        await start(
          lang,
          withResume(before, { page: 'live', editor: { kind: 'roster', draft }, analysis: analysis('quick', 1) }),
        );
        await resume();
        assertNoRemovalForConfirmed(before);
        await expectRevertPrompt();
        await chooseDecision('revert-inputs', true);
        expect(!visible(rosterDialog), 'Unapplied inactive input trapped the editor');
        checkReview(analysis('quick', 1));
        await analysisHome();
        await reload();
        await resume();
        requireCleanLive();
        checkReview(analysis('quick', 1));
        sameConfirmed(before);
      });

      await check(`${lang} B08 remove selected invalid draft-only player`, true, async () => {
        const before = confirmedState();
        await start(lang, before);
        await resume();
        await openRoster();
        const id = await addDraftPlayer(before, true);
        await leaveRoster();
        await resume();
        expect(requireDraft().selected.includes(id), 'Selected invalid draft lost');
        assertNoRemovalForConfirmed(before);
        await removeDraft(id, true);
        rosterDone();
        await tick();
        await settle();
        expect(!visible(rosterDialog), 'Valid confirmed roster could not close');
        await analysisHome();
        await reload();
        await resume();
        requireCleanLive();
        sameConfirmed(before);
      });

      for (const fromAnalysis of [false, true]) {
        await check(
          `${lang} N03 close restored quick editor (${fromAnalysis ? 'analysis' : 'live'}) -> Team -> Home/Reload`,
          true,
          async () => {
            const before = confirmedState();
            await start(lang, pausedQuick(before, fromAnalysis));
            await resume();
            expect(visible(quickClose(lang)), 'Quick editor fixture did not restore');
            await closeQuick(lang);
            expectConsumed();
            expect(!visible(quickClose(lang)), 'Closed quick editor still visible');
            const closed = resumeLocation(stored());
            expect(closed?.page === 'live' || closed?.page === 'analysis', 'Resume context lost on close');
            equal(
              closed.selection?.own,
              { key: 'standby-1-1-opp_serve-0-0', id: 'A' },
              'Own selection changed on close',
            );
            equal(closed.selection?.opponent, null, 'Opponent selection changed on close');
            checkReview(analysis('detail', 1));
            await openRoster();
            expectEditableRoster();
            assertNoRemovalForConfirmed(before);
            await leaveRoster();
            await reload();
            await resume();
            requireCleanLive();
            expect(!visible(quickClose(lang)), 'Closed editor resurrected');
            checkReview(analysis('detail', 1));
            sameConfirmed(before);
          },
        );
      }

      await check(`${lang} N03 quota close preserves actual editor and retry`, true, async () => {
        const before = confirmedState();
        await start(lang, pausedQuick(before));
        await resume();
        const bytes = memory.get(MATCH);
        try {
          setFailWrites(true);
          await closeQuick(lang);
          if (!visible(quickClose(lang)) && savedRallyEditor()?.kind === 'quick')
            throw new FinalDefect('Quick editor closed without consuming persisted draft');
          expect(visible(quickClose(lang)), 'Editor not retained after failed close');
          equal(memory.get(MATCH), bytes, 'Failed close changed confirmed storage');
        } finally {
          setFailWrites(false);
        }
        click('[aria-labelledby="app-confirm-message"] button:last-child');
        await tick();
        await closeQuick(lang);
        expectConsumed();
        expect(!visible(quickClose(lang)), 'Close retry did not close quick editor');
        await analysisHome();
        await reload();
        await resume();
        requireCleanLive();
        expect(!visible(quickClose(lang)), 'Editor resurrected after successful retry');
        sameConfirmed(before);
      });

      await check(`${lang} N03 stale close fails closed`, true, async () => {
        const before = confirmedState();
        await start(lang, pausedQuick(before));
        await resume();
        const external = JSON.stringify({ ...stored(), opponentName: 'Synthetic external change' });
        memory.set(MATCH, external);
        await closeQuick(lang);
        if (!visible(quickClose(lang))) throw new FinalDefect('Stale close dismissed a persisted editor');
        equal(memory.get(MATCH), external, 'Stale dismissal overwrote external storage');
      });

      for (const kind of ['opponent-sub', 'opponent-libero', 'opponent-change'] as const) {
        await check(`${lang} N03 close restored ${kind} -> Team`, true, async () => {
          const { before, paused } = opponentFixture(kind);
          await start(lang, paused);
          await resume();
          const selector =
            kind === 'opponent-change'
              ? '[data-opp-roster-change] > div:first-child button:last-child'
              : (kind === 'opponent-sub' ? '[data-opp-sub]' : '[data-opp-libero]') +
                ' button[aria-label="' +
                (lang === 'de' ? 'Schließen' : 'Close') +
                '"]';
          expect(visible(selector), 'Opponent editor fixture not restored: ' + kind);
          click(selector);
          await tick();
          await settle();
          expectConsumed();
          expect(!visible(selector), 'Opponent editor still visible');
          await openRoster();
          expectEditableRoster();
          await leaveRoster();
          await reload();
          await resume();
          requireCleanLive();
          expect(!visible(selector), 'Closed opponent editor resurrected');
          sameConfirmed(before);
        });
      }

      await check(`${lang} CONTROL actual quick pause is still resumable`, false, async () => {
        const before = confirmedState();
        await start(lang, pausedQuick(before));
        await resume();
        expect(visible(quickClose(lang)), 'Quick fixture missing');
        click('div[class~="z-[150]"] [data-pause-home]');
        await tick();
        await settle();
        expect(visible('[data-home]'), 'Quick Home failed');
        expect(savedRallyEditor()?.kind === 'quick', 'Actual paused editor lost');
        await reload();
        await resume();
        expect(visible(quickClose(lang)), 'Actual paused editor not restored');
        sameConfirmed(before);
      });

      await check(`${lang} CONTROL untouched confirmed roster remains directly closable`, false, async () => {
        const before = confirmedState();
        await start(lang, before);
        await resume();
        await openRoster();
        assertNoRemovalForConfirmed(before);
        rosterDone();
        await tick();
        await settle();
        expect(!visible(rosterDialog), 'Clean roster incorrectly blocked');
        await analysisHome();
        await reload();
        await resume();
        requireCleanLive();
        sameConfirmed(before);
      });

      await check(`${lang} CONTROL competing stored roster remains protected`, false, async () => {
        const { snapshot } = await seedPausedRoster(lang);
        await openSavedAnalysis();
        await openRoster();
        await closeRoster();
        assertPreserved(snapshot);
        await analysisHome();
        assertPreserved(snapshot);
        await reload();
        await resume();
        requireRosterValue('');
      });
    }

    harness.finish('FINAL-FIX', 28, 6, 22);
  } finally {
    harness.dispose();
  }
}

main().catch((error) => {
  result.textContent = 'STOP: ' + String(error);
});
