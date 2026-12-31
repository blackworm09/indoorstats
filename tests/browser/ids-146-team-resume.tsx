import {
  MATCH,
  memory,
  expect,
  visible,
  click,
  tick,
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
    seedPausedRoster,
    analysisHome,
    openRoster,
    leaveRoster,
    requireCleanLive,
    requireDraft,
    changeInput,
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

        const input = '[data-roster-name]';
        changeInput(input, 'Synthetic edit');
        visible(rosterDialog + ' ' + input)?.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
        await tick();
        expect(stored().players[0].name === 'Synthetic edit', 'Autosave failed');

        await leaveRoster();
        await reload();
        await resume();

        requireCleanLive();
        expect(stored().players[0].name === 'Synthetic edit', 'Confirmed change lost');
        sameCanonical(before);
      });

      await check(`${lang} Detail review -> Home -> Live`, true, async () => {
        const before = running();
        await start(lang, before);
        await resume();

        click('[data-nav="detail"]');
        await tick();
        expect(
          visible('[data-nav="detail"][aria-current="page"]') && !visible('[data-open-team]'),
          'Detail navigation invalid',
        );
        await analysisHome();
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
        const { before } = await seedPausedRoster(lang);
        expect(requireDraft().opponent === '', 'Incomplete opponent input lost');
        const paused = stored();

        await reload();
        await resume();
        requireLive();

        expect(visible(rosterDialog), 'Draft editor not resumed');
        expect((visible(rosterDialog + ' [data-setup-opp]') as HTMLInputElement).value === '', 'Draft input lost');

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
        const original = memory.get(MATCH);
        const selector = '[data-roster-name]';
        changeInput(selector, 'Retry player');
        try {
          setFailWrites(true);
          click(rosterDialog + ' footer [data-action-slot="primary"] button:last-child');
          await tick();
          expect(memory.get(MATCH) === original, 'Failed save changed storage');
          expect(
            (visible(rosterDialog + ' ' + selector) as HTMLInputElement)?.value === 'Retry player',
            'Unsaved name lost',
          );
        } finally {
          setFailWrites(false);
        }
        click(rosterDialog + ' footer [data-action-slot="primary"] button:first-child:not(:last-child)');
        await tick();
        expect(stored().players[0].name === 'Retry player', 'Retry did not save roster');
        await leaveRoster();
        await reload();
        await resume();
        requireCleanLive();
        expect(stored().players[0].name === 'Retry player', 'Retried change lost after reload');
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
        changeInput('[data-roster-name]', 'Stale update');
        click(rosterDialog + ' footer [data-action-slot="primary"] button:last-child');
        await tick();

        expect(memory.get(MATCH) === external, 'External update overwritten');
        expect(!visible('[data-home]'), 'Stale pause navigated Home');
        expect(visible(rosterDialog), 'Stale save closed editor');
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
