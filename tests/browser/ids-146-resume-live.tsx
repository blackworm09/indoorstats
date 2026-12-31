import { makeGame, pointsForSetScores } from '../fixtures/game';
import type { GameState } from '../../src/contracts/match';
import {
  mount,
  red,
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
  MissingLive,
  result,
  createResumeHarness,
} from './ids146ResumeHarness';

function afterSets(count: number): GameState {
  const history = Array.from({ length: count }, () => ({
    own: 25,
    opponent: 10,
  }));

  const events = pointsForSetScores(history);

  const base = makeGame(events);
  const lineups: GameState['lineups'] = {};

  for (let n = 1; n <= count; n++) {
    lineups[n] = {
      ...base.lineups[1],
      firstServe: n % 2 ? 'opponent' : 'own',
    };
  }

  return {
    ...base,
    matchId: 'A',
    opponentName: 'Synthetic A',
    oppScout: false,
    lineups,
    templateLineup: base.lineups[1],
    setHistory: history,
    sets: { own: count, opponent: 0 },
  };
}

async function main() {
  const harness = await createResumeHarness((error) => error instanceof MissingLive);
  const { reload, start, resume, resumeLocation, checkReview, check } = harness;
  try {
    for (const lang of ['en', 'de'] as const) {
      for (const mode of ['quick', 'detail'] as const) {
        await check(`${lang} Resume from ${mode} analysis`, true, async () => {
          const review = analysis(mode, mode === 'quick' ? null : 1);
          const before = withResume(running(), review);
          await start(lang, before);

          await resume(mode === 'quick' ? '[data-resume-btn]' : '[data-recent][data-current] [data-recent-resume]');

          requireLive();
          sameCanonical(before);

          click('[data-nav="home"]');
          await tick();
          expect(visible('[data-home]'), 'Home unavailable');
          checkReview(review);

          await reload();
          click('[data-recent][data-current] [data-recent-open]');
          await tick();

          expect(visible(`[data-nav="${mode}"][aria-current="page"]`), 'Explicit analysis did not restore saved mode');
          sameCanonical(before);
        });
      }

      await check(`${lang} Resume from set break`, true, async () => {
        const before = withResume(afterSets(1), analysis('quick', 1, true));

        await start(lang, before);
        await resume();

        if (red) requireLive();
        // IDS-162: the break opens our lineup beside the statistics. Live stays closed until it is prepared.
        expect(visible('[data-own-lineup] [data-set-tactics]'), 'Set preparation was skipped');
        expect(!visible('[data-nav="track"]'), 'Live available before the set was prepared');
        sameCanonical(before);
      });

      await check(`${lang} Resume archived match into Live`, true, async () => {
        const active = withResume(running('A'), { page: 'live' });
        const target = withResume(running('B'), analysis('detail', 1));

        await start(lang, active, [
          {
            id: 'B',
            teamId: null,
            teamName: 'Synthetic team',
            savedAt: 1000,
            state: target,
          },
        ]);

        click('[data-recent]:not([data-current]) [data-recent-resume]');
        await tick();
        click('[aria-labelledby="app-confirm-message"] button:last-child');
        await tick();
        await settle();

        requireLive();
        expect(stored().matchId === 'B', 'Wrong active match');
        expect(
          stored().archivedMatches?.some((m) => m.id === 'A'),
          'Previous active match not archived',
        );
        sameCanonical(target);
      });

      await check(`${lang} Resume editor with saved analysis context`, true, async () => {
        const draft = ownDraft();
        const review = analysis('detail', 1);

        const before = withResume(running(), {
          page: 'live',
          editor: { kind: 'own', draft },
          analysis: review,
        });

        await start(lang, before);
        await resume();

        requireLive();
        expect(visible('[data-own-lineup]'), 'Saved editor missing');
        expect(mount.querySelector<HTMLButtonElement>('[data-lineup-go]')?.disabled, 'Incomplete lineup became valid');
        sameCanonical(before);

        click('[data-own-lineup] [data-pause-home]');
        await tick();

        const saved = resumeLocation(stored());
        expect(saved?.page === 'live' && saved.editor?.kind === 'own', 'Paused editor lost');

        equal(saved.editor.draft.lineup.positions, draft.lineup.positions, 'Draft positions changed');

        checkReview(review);
        sameCanonical(before);
      });

      await check(`${lang} CONTROL direct Live resume`, false, async () => {
        const before = withResume(running(), { page: 'live' });
        await start(lang, before);
        await resume();
        requireLive();
        sameCanonical(before);
      });

      await check(`${lang} CONTROL incomplete first-set preparation`, false, async () => {
        const before = withResume(
          {
            ...makeGame(),
            matchId: 'A',
            opponentName: 'Synthetic A',
            oppScout: false,
            lineups: {},
            templateLineup: null,
          },
          {
            page: 'starting',
            draft: { side: 'own', own: ownDraft() },
          },
        );

        await start(lang, before);
        await resume();

        expect(visible('[data-own-lineup]'), 'Incomplete starting lineup not restored');
        sameCanonical(before);
      });

      await check(`${lang} CONTROL required opponent preparation`, false, async () => {
        const base = afterSets(1);

        const roles = ['setter', 'outside', 'middle', 'opposite', 'outside', 'middle'] as const;

        const before = withResume(
          {
            ...base,
            oppScout: true,
            oppRoster: roles.map((role, i) => ({
              id: `opp-${i + 1}`,
              name: `Opponent ${i + 1}`,
              number: String(i + 1),
              role,
            })),
            lineups: {
              ...base.lineups,
              2: { ...base.lineups[1], firstServe: 'own' },
            },
            oppLineups: {
              1: {
                nums: ['1', '2', '3', '4', '5', '6'],
                roles: ['S', 'OH', 'MB', 'OPP', 'OH', 'MB'],
                libero: { mode: 'none', rec: '', def: '', replaces: [] },
                capture: { kind: 'start' },
              },
            },
          },
          { page: 'live' },
        );

        await start(lang, before);
        await resume();

        expect(visible('[data-set-preparation]'), 'Required opponent overview skipped');
        expect(visible('[data-preparation-team="opponent"]'), 'Missing opponent preparation option');
        sameCanonical(before);
      });

      await check(`${lang} CONTROL explicit analysis stays analysis`, false, async () => {
        const before = withResume(running(), analysis('detail', 1));
        await start(lang, before);

        click('[data-recent][data-current] [data-recent-open]');
        await tick();

        expect(visible('[data-nav="detail"][aria-current="page"]'), 'Explicit analysis redirected to Live');
        sameCanonical(before);
      });

      await check(`${lang} CONTROL completed match stays analysis-only`, false, async () => {
        const before = withResume(afterSets(3), analysis('detail', null));
        await start(lang, before);

        expect(!visible('[data-resume-btn]'), 'Completed match has Resume action');

        expect(
          !visible('[data-recent][data-current] [data-recent-resume]'),
          'Completed match has recent Resume action',
        );

        click('[data-recent][data-current] [data-recent-open]');
        await tick();

        expect(visible('[data-nav="detail"][aria-current="page"]'), 'Completed match did not open Analysis');

        expect(
          mount.querySelector<HTMLButtonElement>('[data-nav="track"]')?.disabled,
          'Completed match can enter Live',
        );

        sameCanonical(before);
      });
    }

    harness.finish('MANUAL-B06', 20, 10, 10);
  } finally {
    harness.dispose();
  }
}

main().catch((error) => {
  result.textContent = 'STOP: ' + String(error);
});
