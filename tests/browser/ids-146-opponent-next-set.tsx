import {
  createMatchHarness,
  renderMatch,
  seedMatch,
  createChecks,
  memory,
  MATCH,
  result,
  expect,
  visible,
  click,
  tick,
  settle,
} from './ids146ResumeHarness';
import { flushSync } from 'react-dom';
import { makeGame, point, pointsForSetScores } from '../fixtures/game';
import type { GameState, OppLineup } from '../../src/types';

type Score = GameState['sets'];

class MissingGate extends Error {}

function fixture(set: number, scout: boolean, ownReady = false, startedLegacy = false): GameState {
  const history: Score[] = Array.from({ length: set - 1 }, (_, i) =>
    i % 2 === 0 ? { own: 25, opponent: 10 } : { own: 10, opponent: 25 },
  );

  const events = pointsForSetScores(history);

  if (startedLegacy) {
    events.push(point('current-legacy-point', 'own', set));
  }

  const base = makeGame(events);
  const ownLineups: GameState['lineups'] = {};
  const opponentLineups: Record<number, OppLineup> = {};

  const roles = ['setter', 'outside', 'middle', 'opposite', 'outside', 'middle', 'setter'] as const;

  const opponentRoster = roles.map((role, i) => ({
    id: `opp-${i + 1}`,
    name: `Opponent ${i + 1}`,
    number: String(i + 1),
    role,
  }));

  for (let n = 1; n < set; n++) {
    ownLineups[n] = {
      ...base.lineups[1],
      firstServe: n % 2 ? 'opponent' : 'own',
    };

    if (scout) {
      opponentLineups[n] = {
        nums: ['1', '2', '3', '4', '5', '6'],
        roles: ['S', 'OH', 'MB', 'OPP', 'OH', 'MB'],
        libero: {
          mode: 'none',
          rec: '',
          def: '',
          replaces: [],
        },
        capture: { kind: 'start' },
      };
    }
  }

  if (ownReady || startedLegacy) {
    ownLineups[set] = {
      ...base.lineups[1],
      firstServe: set === 5 ? null : set % 2 ? 'opponent' : 'own',
    };
  }

  return {
    ...base,
    matchId: startedLegacy ? undefined : 'synthetic-b04',
    opponentName: 'Synthetic B04',
    lineups: ownLineups,
    templateLineup: base.lineups[1],
    setHistory: history,
    sets: {
      own: history.filter((s) => s.own > s.opponent).length,
      opponent: history.filter((s) => s.opponent > s.own).length,
    },
    oppScout: scout,
    oppRoster: scout ? opponentRoster : undefined,
    oppLineups: opponentLineups,
  };
}

function stored(): GameState {
  const raw = memory.get(MATCH);
  expect(raw, 'No synthetic active match');
  return JSON.parse(raw);
}

function requireOpponentEditor() {
  if (!visible('[data-opp-lineup]')) {
    throw new MissingGate('Required opponent editor is missing');
  }
}

async function main() {
  const { render: renderRoot, unmount, dispose, App, openLocalData, setLang } = await createMatchHarness();

  try {
    const { oppActive, oppCourt } = await import('../../src/opp');

    async function resume() {
      renderMatch(renderRoot, App, openLocalData);

      await tick();
      click('[data-resume-btn]');
      await tick();
      await settle();
    }

    async function start(lang: 'de' | 'en', state: GameState) {
      unmount();
      seedMatch(setLang, lang, state);

      await resume();
    }

    async function confirmOpponent(set: number, before: GameState) {
      requireOpponentEditor();

      expect(!visible('[data-manual-end-set]'), 'Set completion available before opponent confirmation');

      expect(!visible('[data-rotation]'), 'Live court available before opponent confirmation');

      expect(!stored().oppLineups?.[set], 'Opponent lineup was confirmed automatically');

      click('[data-opp-lineup] [data-opp-pos="1"]');
      await tick();

      const reserve = visible('[data-opp-lineup] button[data-lineup-player-card="opponent"]:has([title="Opponent 7"])');

      expect(reserve instanceof HTMLButtonElement, 'Opponent reserve unavailable');

      flushSync(() => reserve.click());
      await tick();

      expect(visible('[data-opp-pos="1"]')?.textContent?.includes('Opponent 7'), 'Opponent selection did not change');

      click('[data-opp-lineup] [data-pause-home]');
      await tick();

      expect(visible('[data-home]'), 'Home did not open');
      expect(!stored().oppLineups?.[set], 'Paused draft incorrectly confirmed');

      unmount();
      await resume();
      requireOpponentEditor();

      expect(visible('[data-opp-pos="1"]')?.textContent?.includes('Opponent 7'), 'Opponent draft lost after reload');

      click('[data-opp-go]');
      await tick();
      await settle();

      const after = stored();

      expect(after.oppScout === true, 'Scouting setting lost');
      expect(oppActive(after, set), 'Opponent scouting not active');
      expect(after.oppLineups?.[set]?.nums[0] === '7', 'Confirmed opponent selection lost');
      expect(after.oppLineups?.[set]?.capture?.kind === 'start', 'Incorrect starting lineup capture');
      expect(oppCourt(after, set).nums[0] === '7', 'Opponent court contains incorrect player');

      expect(JSON.stringify(after.events) === JSON.stringify(before.events), 'Preparation changed recorded events');
      expect(JSON.stringify(after.setHistory) === JSON.stringify(before.setHistory), 'Preparation changed set history');

      for (let n = 1; n < set; n++) {
        expect(
          JSON.stringify(after.oppLineups?.[n]) === JSON.stringify(before.oppLineups?.[n]),
          'Previous opponent lineup changed',
        );
      }

      expect(!visible('[data-opp-lineup]'), 'Confirmed opponent editor remains open');

      if (set === 2) {
        expect(visible('[data-opp-court]'), 'Opponent court unavailable after confirmation');
      }
    }

    const { check, finish } = createChecks(unmount, (error) => error instanceof MissingGate);

    for (const lang of ['en', 'de'] as const) {
      for (const set of [2, 3, 5]) {
        await check(`${lang} set ${set}: own -> opponent -> reload -> live`, true, async () => {
          const before = fixture(set, true);
          await start(lang, before);
          if (visible('[data-set-preparation]')) {
            click('[data-preparation-team="own"]');
            await tick();
          }

          click('[data-lineup-go]');
          await tick();
          await settle();

          expect(stored().lineups[set], 'Own lineup not confirmed');

          // IDS-162: the lineup sheet comes first, but the set cannot start without their lineup.
          expect(
            visible('[data-referee-sheet]') && !visible('[data-preparation-next="start"]'),
            'Set could start without the opponent lineup',
          );
          click('[data-preparation-next="opponent"]');
          await tick();

          await confirmOpponent(set, before);
        });
      }

      await check(`${lang} resume after confirmed own lineup`, true, async () => {
        const before = fixture(2, true, true);
        await start(lang, before);
        if (visible('[data-set-preparation]')) {
          click('[data-preparation-team="opponent"]');
          await tick();
        }
        await confirmOpponent(2, before);
      });

      await check(`${lang} CONTROL scouting disabled`, false, async () => {
        await start(lang, fixture(2, false));
        if (visible('[data-set-preparation]')) {
          click('[data-preparation-team="own"]');
          await tick();
        }

        click('[data-lineup-go]');
        await tick();
        await settle();

        expect(stored().lineups[2], 'Own lineup not confirmed');
        expect(!visible('[data-opp-lineup]'), 'Unexpected opponent editor');
        expect(!stored().oppScout, 'Scouting activated implicitly');
      });

      await check(`${lang} CONTROL played legacy set`, false, async () => {
        const before = fixture(2, true, true, true);
        await start(lang, before);

        expect(!visible('[data-opp-lineup]'), 'Opponent preparation forced on played legacy set');
        expect(JSON.stringify(stored().events) === JSON.stringify(before.events), 'Legacy events changed');
      });
    }

    finish('MANUAL-B04', 12, 4, 8);
  } finally {
    dispose();
  }
}

main().catch((error) => {
  result.textContent = 'STOP: ' + String(error);
});
