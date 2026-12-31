import {
  MATCH,
  memory,
  expect,
  equal,
  visible,
  click,
  tick,
  settle,
  analysis,
  withResume,
  running,
  ownDraft,
  stored,
  sameCanonical,
  requireLive,
  LostPausedDraft,
  setFailWrites,
  result,
  createResumeHarness,
} from './ids146ResumeHarness';

async function main() {
  const harness = await createResumeHarness((error) => error instanceof LostPausedDraft);
  const {
    reload,
    start,
    resume,
    resumeLocation,
    checkReview,
    check,

    confirmButton,
    noTeamInAnalysis,

    requireCleanLive,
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
    function otherEditorState() {
      return withResume(running(), {
        page: 'live',
        editor: { kind: 'own', draft: ownDraft() },
        selection: {
          own: { key: 'synthetic', id: 'A' },
          opponent: null,
        },
      });
    }

    for (const lang of ['en', 'de'] as const) {
      await check(`${lang} saved roster -> Analysis -> Home and archive`, true, async () => {
        const { before, snapshot } = await seedPausedRoster(lang);

        await openSavedAnalysis();
        noTeamInAnalysis();
        await analysisHome();

        assertPreserved(snapshot);
        checkReview(analysis('quick', null));
        sameCanonical(before);

        const paused = stored();

        await reload();
        await resume();
        requireRosterValue('');

        await resumeArchive(lang, paused);
        requireRosterValue('');

        sameCanonical(before);
      });

      await check(`${lang} saved roster stays unchanged during review`, true, async () => {
        const { before, snapshot } = await seedPausedRoster(lang);

        await openSavedAnalysis();
        noTeamInAnalysis();

        const original = memory.get(MATCH);

        await tick();
        assertPreserved(snapshot);

        expect(memory.get(MATCH) === original, 'Read-only close wrote match data');

        await analysisHome();

        assertPreserved(snapshot);
        checkReview(analysis('quick', null));

        await resume();
        requireRosterValue('');
        sameCanonical(before);
      });

      await check(`${lang} other editor and selection survive analysis Home`, true, async () => {
        const before = otherEditorState();

        await start(lang, before);

        const snapshot = resumeLocation(stored());
        expect(snapshot?.page === 'live' && snapshot.editor?.kind === 'own', 'Own editor fixture missing');

        await openSavedAnalysis();
        noTeamInAnalysis();
        await analysisHome();

        assertPreserved(snapshot);
        checkReview(analysis('quick', null));

        await reload();
        await resume();

        requireLive();
        expect(visible('[data-own-lineup]'), 'Previously saved own editor not restored');

        sameCanonical(before);
      });

      await check(`${lang} competing roster autosave cannot replace draft`, true, async () => {
        const { before, snapshot } = await seedPausedRoster(lang);

        await openSavedAnalysis();
        noTeamInAnalysis();

        const original = memory.get(MATCH);

        expect(!visible('[data-roster-add]') && !visible('[data-setup-opp]'), 'Competing editor visible');
        await tick();
        assertPreserved(snapshot);
        expect(memory.get(MATCH) === original, 'Competing autosave modified stored match');
        await analysisHome();
        assertPreserved(snapshot);

        await resume();
        requireRosterValue('');
        equal(stored().subLimit, before.subLimit, 'Substitution limit changed');

        sameCanonical(before);
      });

      await check(`${lang} protected draft survives quota failure and retry`, true, async () => {
        const { before, snapshot } = await seedPausedRoster(lang);

        await openSavedAnalysis();
        noTeamInAnalysis();

        const original = memory.get(MATCH);

        try {
          setFailWrites(true);

          click('[data-nav="home"]');
          await tick();

          expect(memory.get(MATCH) === original, 'Failed pause modified storage');
          expect(!visible('[data-home]'), 'Failed pause navigated Home');
          noTeamInAnalysis();

          setFailWrites(false);

          click(confirmButton);
          await tick();
          await settle();

          expect(visible('[data-home]'), 'Retry failed');

          assertPreserved(snapshot);
          checkReview(analysis('quick', null));

          await reload();
          await resume();
          requireRosterValue('');
        } finally {
          setFailWrites(false);
        }

        sameCanonical(before);
      });

      await check(`${lang} saved rally editor survives analysis Home`, true, async () => {
        const before = withResume(running(), {
          page: 'live',
          selection: {
            own: { key: 'synthetic', id: 'A' },
            opponent: null,
            editor: { kind: 'quick', playerId: 'A' },
          },
        });

        await start(lang, before);

        const snapshot = resumeLocation(stored());

        expect(
          snapshot?.page === 'live' && snapshot.selection?.editor?.kind === 'quick',
          'Rally editor fixture missing',
        );

        await openSavedAnalysis();
        noTeamInAnalysis();
        await analysisHome();

        assertPreserved(snapshot);
        checkReview(analysis('quick', null));
        sameCanonical(before);
      });

      await check(`${lang} CONTROL clean explicit analysis -> Home -> Live`, false, async () => {
        const before = running();

        await start(lang, before);
        await openSavedAnalysis();
        noTeamInAnalysis();

        expect(visible('[data-nav="track"]'), 'Live return missing');
        await analysisHome();
        await resume();

        requireCleanLive();
        checkReview(analysis('quick', null));
        sameCanonical(before);
      });

      await check(`${lang} CONTROL actual resumed draft successfully saved`, false, async () => {
        const { before } = await seedPausedRoster(lang);

        await resume();
        requireRosterValue('');

        changeOpponent('Synthetic repaired');
        await closeRoster();

        equal(stored().opponentName, 'Synthetic repaired', 'Actual roster save lost');

        const saved = resumeLocation(stored());
        expect(!(saved?.page === 'live' && saved.editor?.kind === 'roster'), 'Confirmed roster draft was not consumed');

        await analysisHome();
        await resume();

        requireCleanLive();

        equal(stored().opponentName, 'Synthetic repaired', 'Confirmed change lost after resume');

        sameCanonical(before);
      });

      await check(`${lang} CONTROL actual resumed draft reverted and confirmed`, false, async () => {
        const { before } = await seedPausedRoster(lang);

        await resume();
        requireRosterValue('');

        changeOpponent(before.opponentName);
        await closeRoster();

        const saved = resumeLocation(stored());
        expect(
          !(saved?.page === 'live' && saved.editor?.kind === 'roster'),
          'Explicitly confirmed clean draft remained',
        );

        await analysisHome();
        await resume();

        requireCleanLive();
        sameCanonical(before);
      });

      await check(`${lang} CONTROL explicit analysis without Team`, false, async () => {
        const { before, snapshot } = await seedPausedRoster(lang);

        await openSavedAnalysis();
        await analysisHome();

        assertPreserved(snapshot);
        checkReview(analysis('quick', null));

        await resume();
        requireRosterValue('');
        sameCanonical(before);
      });

      await check(`${lang} CONTROL stale storage remains protected`, false, async () => {
        await seedPausedRoster(lang);
        await openSavedAnalysis();
        noTeamInAnalysis();

        const external = JSON.stringify({
          ...stored(),
          opponentName: 'External synthetic change',
        });

        memory.set(MATCH, external);

        click('[data-nav="home"]');
        await tick();

        expect(memory.get(MATCH) === external, 'Stale pause overwrote external update');
        expect(!visible('[data-home]'), 'Stale pause navigated Home');
        noTeamInAnalysis();
      });

      await check(`${lang} CONTROL other editor survives direct return to Live`, false, async () => {
        const before = otherEditorState();

        await start(lang, before);

        const snapshot = resumeLocation(stored());
        expect(snapshot, 'Other editor fixture missing');

        await openSavedAnalysis();
        noTeamInAnalysis();
        assertPreserved(snapshot);
        await resume('[data-nav="track"]');
        requireLive();
        expect(visible('[data-own-lineup]'), 'Other editor no longer restored');

        sameCanonical(before);
      });
    }
    harness.finish('MANUAL-B07', 24, 12, 12);
  } finally {
    harness.dispose();
  }
}

main().catch((error) => {
  result.textContent = 'STOP: ' + String(error);
});
