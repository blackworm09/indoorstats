import { createRoot, type Root } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { makeGame, point } from '../fixtures/game';
import type { GameState, ResumeLocation, OwnLineupDraft, SavedMatch } from '../../src/types';

type Analysis = Extract<ResumeLocation, { page: 'analysis' }>;

const MATCH = 'indoorstats_match';
const memory = new Map<string, string>();

const syntheticStorage = {
  getItem: (key: string) => memory.get(key) ?? null,
  setItem: (key: string, value: string) => {
    memory.set(key, String(value));
  },
  removeItem: (key: string) => { memory.delete(key); },
  clear: () => { memory.clear(); },
  key: (i: number) => [...memory.keys()][i] ?? null,
  get length() { return memory.size; },
};

const result = document.getElementById('result')!;
const mount = document.getElementById('mount')!;
const red = new URLSearchParams(location.search).get('phase') === 'red';

class MissingLive extends Error {}

function expect(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}

function equal(actual: unknown, expected: unknown, message: string) {
  expect(JSON.stringify(actual) === JSON.stringify(expected),
    message + ': ' + JSON.stringify(actual));
}

function visible(selector: string): HTMLElement | undefined {
  return [...mount.querySelectorAll<HTMLElement>(selector)].find(
    el => el.getClientRects().length > 0 && !el.closest('.hidden'),
  );
}

function click(selector: string) {
  const el = visible(selector);
  expect(el instanceof HTMLButtonElement && !el.disabled,
    'Unavailable button: ' + selector);
  flushSync(() => el.click());
}

const tick = () => new Promise<void>(
  resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
);

const settle = () => new Promise<void>(
  resolve => setTimeout(resolve, 450),
);

function analysis(mode: 'quick' | 'detail', filter: number | null,
    betweenSets = false): Analysis {
  return { page: 'analysis', mode, filter, betweenSets };
}

function withResume(state: GameState, saved: ResumeLocation): GameState {
  return {
    ...state,
    resume: {
      version: 1,
      matchId: state.matchId ?? null,
      set: state.setHistory.length + 1,
      location: saved,
    },
  };
}

function running(id = 'A'): GameState {
  return {
    ...makeGame([point('played-' + id, 'opponent')]),
    matchId: id,
    opponentName: 'Synthetic ' + id,
    oppScout: false,
  };
}

function afterSets(count: number): GameState {
  const history = Array.from({ length: count }, () => ({
    own: 25, opponent: 10,
  }));

  const events = history.flatMap((score, i) => [
    ...Array.from({ length: score.own }, (_, j) =>
      point(`s${i + 1}-own-${j}`, 'own', i + 1)),
    ...Array.from({ length: score.opponent }, (_, j) =>
      point(`s${i + 1}-opp-${j}`, 'opponent', i + 1)),
  ]);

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

function ownDraft(): OwnLineupDraft {
  return {
    lineup: {
      ...makeGame().lineups[1],
      positions: ['A', 'B', null, null, null, null],
      firstServe: null,
    },
    editor: {
      libMode: 0,
      pendingLibero: null,
      pendingPhase: null,
      customLiberoReplaces: false,
      pendingLiberoReplaces: [],
      slot: 5,
    },
  };
}

function stored(): GameState & { archivedMatches?: SavedMatch[] } {
  const raw = memory.get(MATCH);
  expect(raw, 'No synthetic active match');
  return JSON.parse(raw);
}

function sameCanonical(before: GameState) {
  const after = stored();
  equal(after.events, before.events, 'Events changed');
  equal(after.sets, before.sets, 'Match result changed');
  equal(after.setHistory, before.setHistory, 'Set history changed');
  equal(after.lineups, before.lineups, 'Confirmed own lineup changed');
  equal(after.oppLineups, before.oppLineups, 'Confirmed opponent lineup changed');
  equal(after.pending, before.pending, 'Pending rally changed');
}

function requireLive() {
  if (visible('[data-nav="track"][aria-current="page"]')) return;

  if (visible('[data-nav="quick"][aria-current="page"]')
    || visible('[data-nav="detail"][aria-current="page"]')) {
    throw new MissingLive('Resume opened analysis instead of Live');
  }

  throw new Error('Neither Live nor Analysis is active');
}

async function main() {
  if (location.hostname !== '127.0.0.1' || location.port !== '41731') {
    throw new Error('STOP: dedicated loopback origin required');
  }

  const original = Object.getOwnPropertyDescriptor(window, 'localStorage');
  Object.defineProperty(window, 'localStorage', {
    configurable: true, value: syntheticStorage,
  });

  let root: Root | undefined;

  function unmount() {
    if (root) {
      flushSync(() => root!.unmount());
      root = undefined;
    }
  }

  try {
    expect(window.localStorage === syntheticStorage,
      'Storage isolation failed');

    const [
      { default: App },
      { openLocalData },
      { setLang },
      { resumeLocation, analysisResumeLocation },
    ] = await Promise.all([
      import('../../src/App'),
      import('../../src/storage'),
      import('../../src/i18n'),
      import('../../src/resumeContext'),
    ]);

    async function reload() {
      unmount();

      const local = openLocalData();
      expect(!local.invalid && local.isLifecycleCurrent(),
        'Synthetic fixture rejected');

      root = createRoot(mount);
      flushSync(() => root!.render(
        <App local={local} testTeamInitialization="ready" />,
      ));

      await tick();
      expect(visible('[data-home]'), 'Home unavailable');
    }

    async function start(lang: 'de' | 'en', state: GameState,
        archives: SavedMatch[] = []) {
      unmount();
      memory.clear();
      setLang(lang);

      memory.set(MATCH, JSON.stringify({
        ...state, archivedMatches: archives,
      }));

      await reload();
    }

    async function resume(selector = '[data-resume-btn]') {
      click(selector);
      await tick();
      await settle();
    }

    function checkReview(expected: Analysis) {
      const actual = analysisResumeLocation(stored());
      expect(actual, 'Saved analysis context lost');
      equal(actual.mode, expected.mode, 'Analysis mode changed');
      equal(actual.filter, expected.filter, 'Analysis filter changed');
    }

    let pass = 0;
    let expectedRed = 0;
    let unexpected = 0;
    const lines: string[] = [];

    async function check(name: string, shouldFail: boolean,
        run: () => Promise<void>) {
      try {
        await run();

        if (red && shouldFail) {
          lines.push('UNEXPECTED GREEN: ' + name);
          unexpected++;
        } else {
          lines.push('PASS: ' + name);
          pass++;
        }
      } catch (error) {
        if (red && shouldFail && error instanceof MissingLive) {
          lines.push('EXPECTED RED: ' + name);
          expectedRed++;
        } else {
          lines.push('UNEXPECTED: ' + name + ': ' + String(error));
          unexpected++;
        }
      } finally {
        unmount();
        result.textContent = lines.join('\n');
      }
    }

    for (const lang of ['en', 'de'] as const) {
      for (const mode of ['quick', 'detail'] as const) {
        await check(`${lang} Resume from ${mode} analysis`,
          true, async () => {
            const review = analysis(mode, mode === 'quick' ? null : 1);
            const before = withResume(running(), review);
            await start(lang, before);

            await resume(mode === 'quick'
              ? '[data-resume-btn]'
              : '[data-recent][data-current] [data-recent-resume]');

            requireLive();
            sameCanonical(before);

            click('[data-nav="home"]');
            await tick();
            expect(visible('[data-home]'), 'Home unavailable');
            checkReview(review);

            await reload();
            click('[data-recent][data-current] [data-recent-open]');
            await tick();

            expect(visible(`[data-nav="${mode}"][aria-current="page"]`),
              'Explicit analysis did not restore saved mode');
            sameCanonical(before);
          });
      }

      await check(`${lang} Resume from set break`, true, async () => {
        const before = withResume(
          afterSets(1), analysis('quick', 1, true),
        );

        await start(lang, before);
        await resume();

        if (red) requireLive();
        // IDS-162: the break opens our lineup beside the statistics. Live stays closed until it is prepared.
        expect(visible('[data-own-lineup] [data-set-tactics]'), 'Set preparation was skipped');
        expect(!visible('[data-nav="track"]'), 'Live available before the set was prepared');
        sameCanonical(before);
      });

      await check(`${lang} Resume archived match into Live`,
        true, async () => {
          const active = withResume(running('A'), { page: 'live' });
          const target = withResume(running('B'), analysis('detail', 1));

          await start(lang, active, [{
            id: 'B', teamId: null, teamName: 'Synthetic team',
            savedAt: 1000, state: target,
          }]);

          click('[data-recent]:not([data-current]) [data-recent-resume]');
          await tick();
          click('[aria-labelledby="app-confirm-message"] button:last-child');
          await tick();
          await settle();

          requireLive();
          expect(stored().matchId === 'B', 'Wrong active match');
          expect(stored().archivedMatches?.some(m => m.id === 'A'),
            'Previous active match not archived');
          sameCanonical(target);
        });

      await check(`${lang} Resume editor with saved analysis context`,
        true, async () => {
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
          expect(mount.querySelector<HTMLButtonElement>(
            '[data-lineup-go]',
          )?.disabled, 'Incomplete lineup became valid');
          sameCanonical(before);

          click('[data-own-lineup] [data-pause-home]');
          await tick();

          const saved = resumeLocation(stored());
          expect(saved?.page === 'live' && saved.editor?.kind === 'own',
            'Paused editor lost');

          equal(saved.editor.draft.lineup.positions,
            draft.lineup.positions, 'Draft positions changed');

          checkReview(review);
          sameCanonical(before);
        });

      await check(`${lang} CONTROL direct Live resume`,
        false, async () => {
          const before = withResume(running(), { page: 'live' });
          await start(lang, before);
          await resume();
          requireLive();
          sameCanonical(before);
        });

      await check(`${lang} CONTROL incomplete first-set preparation`,
        false, async () => {
          const before = withResume({
            ...makeGame(),
            matchId: 'A',
            opponentName: 'Synthetic A',
            oppScout: false,
            lineups: {},
            templateLineup: null,
          }, {
            page: 'starting',
            draft: { side: 'own', own: ownDraft() },
          });

          await start(lang, before);
          await resume();

          expect(visible('[data-own-lineup]'),
            'Incomplete starting lineup not restored');
          sameCanonical(before);
        });

      await check(`${lang} CONTROL required opponent preparation`,
        false, async () => {
          const base = afterSets(1);

          const roles = [
            'setter', 'outside', 'middle',
            'opposite', 'outside', 'middle',
          ] as const;

          const before = withResume({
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
          }, { page: 'live' });

          await start(lang, before);
          await resume();

          expect(visible('[data-set-preparation]'), 'Required opponent overview skipped');
          expect(visible('[data-preparation-team="opponent"]'), 'Missing opponent preparation option');
          sameCanonical(before);
        });

      await check(`${lang} CONTROL explicit analysis stays analysis`,
        false, async () => {
          const before = withResume(running(), analysis('detail', 1));
          await start(lang, before);

          click('[data-recent][data-current] [data-recent-open]');
          await tick();

          expect(visible('[data-nav="detail"][aria-current="page"]'),
            'Explicit analysis redirected to Live');
          sameCanonical(before);
        });

      await check(`${lang} CONTROL completed match stays analysis-only`,
        false, async () => {
          const before = withResume(afterSets(3), analysis('detail', null));
          await start(lang, before);

          expect(!visible('[data-resume-btn]'),
            'Completed match has Resume action');

          expect(!visible('[data-recent][data-current] [data-recent-resume]'),
            'Completed match has recent Resume action');

          click('[data-recent][data-current] [data-recent-open]');
          await tick();

          expect(visible('[data-nav="detail"][aria-current="page"]'),
            'Completed match did not open Analysis');

          expect(mount.querySelector<HTMLButtonElement>(
            '[data-nav="track"]',
          )?.disabled, 'Completed match can enter Live');

          sameCanonical(before);
        });
    }

    const success = red
      ? pass === 10 && expectedRed === 10 && unexpected === 0
      : pass === 20 && expectedRed === 0 && unexpected === 0;

    result.textContent = lines.join('\n') +
      `\n\n${pass} PASS / ${expectedRed} EXPECTED RED / ${unexpected} UNEXPECTED\n` +
      (success
        ? `MANUAL-B06 ${red ? 'BASELINE RED' : 'GREEN'} PASS`
        : 'STOP: Unexpected test result');
  } finally {
    unmount();

    if (original) {
      Object.defineProperty(window, 'localStorage', original);
    } else {
      Reflect.deleteProperty(window, 'localStorage');
    }
  }
}

main().catch(error => {
  result.textContent = 'STOP: ' + String(error);
});