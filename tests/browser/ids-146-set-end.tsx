import {
  createMatchHarness,
  renderMatch,
  seedMatch,
  memory,
  MATCH,
  result,
  mount,
  expect,
  visible,
  tick,
  settle,
  setFailWrites,
  writeCount,
  resetWriteCount,
} from './ids146ResumeHarness';
// IDS-146 RV-B03: real React confirmation handlers with synthetic storage.
import { flushSync } from 'react-dom';
import type { GameState } from '../../src/types';
import { makeGame, pointsForSetScores } from '../fixtures/game';

type Score = GameState['sets'];
const auto = '[data-set-end-confirm]';
const manual = '[data-manual-end-set]';
const confirm = '[aria-labelledby="app-confirm-message"] button:last-child';

function button(selector: string): HTMLButtonElement {
  const el = visible(selector);
  expect(el instanceof HTMLButtonElement && !el.disabled, 'Unavailable button: ' + selector);
  return el;
}

function click(selector: string) {
  flushSync(() => button(selector).click());
}

function repeat(el: HTMLButtonElement) {
  flushSync(() => {
    el.click();
    el.click();
    el.click();
  });
}

function fixture(history: Score[], current: Score): GameState {
  const scores = [...history, current];
  const events = pointsForSetScores(scores);

  const base = makeGame(events);
  const lineups: GameState['lineups'] = {};

  for (let set = 1; set <= scores.length; set++) {
    lineups[set] = {
      ...base.lineups[1],
      firstServe: set % 2 ? 'opponent' : 'own',
    };
  }

  return {
    ...base,
    matchId: 'synthetic-b03',
    opponentName: 'Synthetic B03',
    lineups,
    templateLineup: base.lineups[1],
    setHistory: history,
    sets: {
      own: history.filter((s) => s.own > s.opponent).length,
      opponent: history.filter((s) => s.opponent > s.own).length,
    },
    resume: {
      version: 1,
      matchId: 'synthetic-b03',
      set: scores.length,
      location: { page: 'live' },
    },
  };
}

function stored(): GameState {
  const raw = memory.get(MATCH);
  expect(raw, 'No synthetic active match');
  return JSON.parse(raw);
}

function checkState(own: number, opponent: number, sets: number) {
  const state = stored();
  expect(
    state.sets.own === own && state.sets.opponent === opponent,
    'Wrong stored match result: ' + JSON.stringify(state.sets),
  );
  expect(state.setHistory.length === sets, 'Wrong set history length');
  expect(!state.setHistory.some((s) => s.own === s.opponent), 'Unexpected tied completed set');
}

function checkDisplayedScore(own: number, opponent: number) {
  const score = [...mount.querySelectorAll('header .tabular-nums.leading-none')].map((element) => element.textContent);
  expect(score.join(':') === `${own}:${opponent}`, 'Wrong displayed point score: ' + score.join(':'));
}

async function main() {
  const { render: renderRoot, unmount, dispose, App, openLocalData, setLang } = await createMatchHarness();

  try {
    async function start(lang: 'de' | 'en', history: Score[], score: Score) {
      setFailWrites(false);
      seedMatch(setLang, lang, fixture(history, score));

      renderMatch(renderRoot, App, openLocalData);

      await tick();
      click('[data-resume-btn]');
      await tick();
      resetWriteCount();
    }

    const ownWin = { own: 25, opponent: 2 };
    const oppWin = { own: 10, opponent: 25 };

    const cases = [
      {
        name: 'automatic repeated confirmation',
        run: async (lang: 'de' | 'en') => {
          await start(lang, [ownWin], { own: 25, opponent: 10 });

          const oldButton = button(auto);
          repeat(oldButton);
          await tick();

          if (oldButton.isConnected) {
            flushSync(() => oldButton.click());
          }

          await tick();
          checkState(2, 0, 2);
          checkDisplayedScore(25, 10);
          expect(writeCount() === 1, 'Expected exactly one confirmed write');
          expect(visible('[data-next-set]'), 'Missing next set action');
        },
      },
      {
        name: 'manual repeated confirmation at 10-8',
        run: async (lang: 'de' | 'en') => {
          await start(lang, [ownWin], { own: 10, opponent: 8 });

          click(manual);
          await tick();
          repeat(button(confirm));
          await tick();

          checkState(2, 0, 2);
          expect(writeCount() === 1, 'Manual confirmation written more than once');
          expect(stored().setHistory[1].own === 10, 'Manual early completion changed score');
          checkDisplayedScore(10, 8);
        },
      },
      {
        name: 'opponent wins deciding fifth set',
        run: async (lang: 'de' | 'en') => {
          await start(lang, [ownWin, oppWin, ownWin, oppWin], { own: 14, opponent: 16 });

          repeat(button(auto));
          await tick();

          checkState(2, 3, 5);
          checkDisplayedScore(84, 70);
          expect(writeCount() === 1, 'Final set written more than once');
          expect(!visible('[data-next-set]'), 'Next set offered after match end');
        },
      },
      {
        name: 'failed storage write and successful retry',
        run: async (lang: 'de' | 'en') => {
          await start(lang, [ownWin], { own: 25, opponent: 10 });

          const before = memory.get(MATCH);
          setFailWrites(true, 'Synthetic quota failure');

          click(auto);
          await tick();

          expect(memory.get(MATCH) === before, 'Failed write changed stored match');
          expect(writeCount() === 0, 'Unexpected successful write');
          expect(visible('[data-nav="track"][aria-current="page"]'), 'Navigated away after failed write');
          checkDisplayedScore(25, 10);

          setFailWrites(false);
          click(confirm);
          await settle();

          click(auto);
          await tick();

          checkState(2, 0, 2);
          checkDisplayedScore(25, 10);
          expect(Number(writeCount()) === 1, 'Retry did not produce exactly one write');
        },
      },
      {
        name: 'stale confirmation after Home and fresh resume',
        run: async (lang: 'de' | 'en') => {
          await start(lang, [ownWin], { own: 25, opponent: 10 });

          const oldButton = button(auto);
          const home = oldButton.parentElement?.parentElement?.querySelector<HTMLButtonElement>('[data-pause-home]');

          expect(home, 'Missing Home action in set confirmation');

          flushSync(() => {
            home.click();
            oldButton.click();
          });

          await tick();
          checkState(1, 0, 1);
          expect(visible('[data-home]'), 'Home did not open');

          await settle();
          click('[data-resume-btn]');
          await tick();

          resetWriteCount();
          click(auto);
          await tick();

          checkState(2, 0, 2);
          expect(writeCount() === 1, 'Fresh resume confirmation failed');
        },
      },
    ];

    const lines: string[] = [];
    let pass = 0;
    let fail = 0;

    for (const lang of ['en', 'de'] as const) {
      for (const test of cases) {
        try {
          await test.run(lang);
          lines.push(`PASS ${lang} ${test.name}`);
          pass++;
        } catch (error) {
          lines.push(`FAIL ${lang} ${test.name}: ${String(error)}`);
          fail++;
        } finally {
          setFailWrites(false);
          unmount();
          result.textContent = lines.join('\n');
        }
      }
    }

    result.textContent =
      lines.join('\n') +
      `\n\n${pass === 10 && fail === 0 ? 'MANUAL-B03 BROWSER GREEN PASS' : 'STOP'}: ${pass} pass, ${fail} fail`;
  } finally {
    dispose();
  }
}

main().catch((error) => {
  result.textContent = 'STOP: ' + String(error);
});
