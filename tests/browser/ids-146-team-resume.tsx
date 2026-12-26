import {
  MATCH,
  memory,
  expect,
  visible,
  click,
  tick,
  settle,
  analysis,
  running,
  stored,
  sameCanonical,
  requireLive,
  MissingLive,
  setFailWrites,
  result,
  createResumeHarness,
} from './ids146ResumeHarness';

async function main() {
  const harness = await createResumeHarness((error) => error instanceof MissingLive);
  const {
    reload,
    start,
    resume,
    checkReview,
    check,
    rosterDialog,
    rosterHome,
    openRoster,
    leaveRoster,
    requireCleanLive,
    requireDraft,
    changeOpponent,
    resumeArchive,
  } = harness;
  try {
    for (const lang of ['en', 'de'] as const) {
      await check(`${lang} clean roster -> Home -> Live`, true, async () => {
        const before = running();
        await start(lang, before);
        await resume();
        await openRoster();
        await leaveRoster();
        await resume();

        requireCleanLive();
        sameCanonical(before);
      });

      await check(`${lang} autosaved roster -> reload -> Live`, true, async () => {
        const before = running();
        await start(lang, before);
        await resume();
        await openRoster();

        click(rosterDialog + ' button[aria-label="+"]');
        await tick();

        expect(stored().subLimit === before.subLimit + 1, 'Autosave failed');

        await leaveRoster();
        await reload();
        await resume();

        requireCleanLive();
        expect(stored().subLimit === before.subLimit + 1, 'Confirmed change lost');
        sameCanonical(before);
      });

      await check(`${lang} clean roster from analysis -> Live`, true, async () => {
        const before = running();
        await start(lang, before);
        await resume();

        click('[data-nav="detail"]');
        await tick();
        await openRoster();
        await leaveRoster();
        await resume();

        requireCleanLive();
        checkReview(analysis('detail', 1));
        sameCanonical(before);
      });

      await check(`${lang} clean roster archive -> Live`, true, async () => {
        const before = running();
        await start(lang, before);
        await resume();
        await openRoster();
        await leaveRoster();

        const paused = stored();
        await resumeArchive(lang, paused);

        requireCleanLive();
        sameCanonical(before);
      });

      await check(`${lang} CONTROL incomplete draft survives reload and archive`, false, async () => {
        const before = running();
        await start(lang, before);
        await resume();
        await openRoster();

        changeOpponent('');
        await leaveRoster();

        expect(requireDraft().opponent === '', 'Incomplete opponent input lost');
        const paused = stored();

        await reload();
        await resume();
        requireLive();

        expect(visible(rosterDialog), 'Draft editor not resumed');
        expect((visible(rosterDialog + ' [data-setup-opp]') as HTMLInputElement).value === '', 'Draft input lost');

        await leaveRoster();
        await resumeArchive(lang, paused);

        expect(visible(rosterDialog), 'Archived draft not resumed');
        expect((visible(rosterDialog + ' [data-setup-opp]') as HTMLInputElement).value === '', 'Archived input lost');
        sameCanonical(before);
      });

      await check(`${lang} CONTROL quota failure and retry preserve draft`, false, async () => {
        const before = running();
        await start(lang, before);
        await resume();
        await openRoster();

        changeOpponent('');
        const original = memory.get(MATCH);

        try {
          setFailWrites(true);
          click(rosterHome);
          await tick();

          expect(memory.get(MATCH) === original, 'Failed pause changed storage');
          expect(!visible('[data-home]'), 'Failed pause navigated Home');
          expect(visible(rosterDialog), 'Editor lost on failure');

          setFailWrites(false);
          click('[aria-labelledby="app-confirm-message"] button:last-child');
          await tick();
          await settle();

          expect(visible('[data-home]'), 'Retry did not reach Home');
          expect(requireDraft().opponent === '', 'Retry lost draft');

          await reload();
          await resume();
          expect(visible(rosterDialog), 'Retry draft missing');
        } finally {
          setFailWrites(false);
        }

        sameCanonical(before);
      });

      await check(`${lang} CONTROL stale storage fails closed`, false, async () => {
        await start(lang, running());
        await resume();
        await openRoster();

        const external = JSON.stringify({
          ...stored(),
          opponentName: 'External synthetic change',
        });

        memory.set(MATCH, external);
        click(rosterHome);
        await tick();

        expect(memory.get(MATCH) === external, 'External update overwritten');
        expect(!visible('[data-home]'), 'Stale pause navigated Home');
        expect(visible(rosterDialog), 'Stale editor lost');
      });
    }
    harness.finish('MANUAL-B06.1', 14, 6, 8);
  } finally {
    harness.dispose();
  }
}

main().catch((error) => {
  result.textContent = 'STOP: ' + String(error);
});
