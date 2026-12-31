import { createMatchHarness, seedMatch, memory, MATCH, result, visible, tick } from './ids146ResumeHarness';
// IDS-146 RV-B02: real React mounts and navigation, isolated synthetic storage.
// Run only on a dedicated local Vite origin, never on a production deployment.
import { flushSync } from 'react-dom';
import type { GameState } from '../../src/contracts/match';
import type { RallySelection, ResumeLocation } from '../../src/contracts/resume';
import { makeGame, point } from '../fixtures/game';
class AssertionFailure extends Error {}
function expect(condition: unknown, message: string): asserts condition {
  if (!condition) throw new AssertionFailure(message);
}
function click(selector: string) {
  const el = visible(selector);
  if (!el || (el instanceof HTMLButtonElement && el.disabled)) throw new Error('Unavailable control: ' + selector);
  flushSync(() => el.click());
}
const sub: RallySelection = {
  own: { key: '', id: null },
  opponent: null,
  editor: { kind: 'opponent-sub', slot: 2, number: '17', role: 'MB' },
};
const lib: RallySelection = {
  own: { key: '', id: null },
  opponent: null,
  editor: {
    kind: 'opponent-libero',
    libero: { mode: 'two', rec: '12', def: '', replaces: [2, 5] },
    field: 'def',
    number: '19',
  },
};
const ownSelection: RallySelection = { own: { key: 'standby-1-1-opp_serve-0-0', id: 'B' }, opponent: null };
const live = (selection?: RallySelection): ResumeLocation => ({ page: 'live', selection });
const report = (selection?: RallySelection): ResumeLocation => ({
  page: 'analysis',
  mode: 'detail',
  filter: 1,
  betweenSets: false,
  selection,
});
function game(id: string, location: ResumeLocation): GameState {
  return {
    ...makeGame([point('synthetic-point', 'opponent')]),
    matchId: id,
    opponentName: 'Synthetic ' + id,
    oppScout: true,
    oppLineups: {
      1: {
        nums: ['11', '12', '13', '14', '15', '16'],
        roles: ['S', 'OH', 'MB', 'OPP', 'OH', 'MB'],
        libero: { mode: 'none', rec: '', def: '', replaces: [] },
      },
    },
    resume: { version: 1, matchId: id, set: 1, location },
  };
}
const currentRow = '[data-recent][data-current] [data-recent-open]';
const archivedRow = '[data-recent]:not([data-current]) [data-recent-open]';
const track = '[data-nav="track"]';
const detail = '[data-nav="detail"]';
function checkSub() {
  expect(
    visible('[data-opp-sub] [data-keypad-value]')?.textContent?.trim() === '17',
    'manual opponent number 17 not restored',
  );
  expect(visible('[data-opp-sub] [data-role="MB"]')?.classList.contains('text-secondary'), 'role MB not restored');
}
function checkLib() {
  expect(
    visible('[data-opp-libero] [data-keypad-value]')?.textContent?.trim() === '19',
    'libero number 19 not restored',
  );
  expect(
    visible('[data-opp-libero] [data-libfield="def"]')?.classList.contains('border-secondary'),
    'libero defence field not selected',
  );
  expect(
    visible('[data-opp-libero] [data-libfield="rec"]')?.textContent?.trim() === '#12',
    'libero reception number not restored',
  );
}
function checkSelected(id: string) {
  expect(
    visible(`[data-slot="${id}"]`)?.classList.contains('border-primary'),
    'own player ' + id + ' not restored/retained',
  );
}
async function main() {
  const { render: renderRoot, unmount, dispose, App, openLocalData, setLang } = await createMatchHarness();

  try {
    async function start(lang: 'de' | 'en', loc: ResumeLocation, archived = false) {
      const a = game('A', loc);
      const b = game('B', live());
      seedMatch(
        setLang,
        lang,
        a,
        archived ? [{ id: 'B', teamId: null, teamName: 'Synthetic team', savedAt: 1, state: b }] : [],
      );
      const local = openLocalData();
      if (local.invalid || !local.isLifecycleCurrent() || local.active?.matchId !== 'A')
        throw new Error('Synthetic fixture invalid');
      renderRoot(<App local={local} testTeamInitialization="ready" />);
      await tick();
      if (!visible('[data-home]')) throw new Error('Home did not mount');
    }
    function checkUnchanged(before: string) {
      expect(memory.get(MATCH) === before, 'navigation changed confirmed snapshot or resume data');
    }
    const cases = [
      {
        name: 'RED1 current analysis -> live: number',
        red: 'manual opponent number 17 not restored',
        loc: live(sub),
        archived: false,
        run: () => {
          click(currentRow);
          click(track);
          checkSub();
        },
      },
      {
        name: 'RED2 current analysis -> live: libero',
        red: 'libero number 19 not restored',
        loc: live(lib),
        archived: false,
        run: () => {
          click(currentRow);
          click(track);
          checkLib();
        },
      },
      {
        name: 'RED3 archived analysis -> active live',
        red: 'manual opponent number 17 not restored',
        loc: live(sub),
        archived: true,
        run: () => {
          click(archivedRow);
          click(track);
          checkSub();
        },
      },
      {
        name: 'RED4 archived analysis -> active saved analysis -> live',
        red: 'own player B not restored/retained',
        loc: report(ownSelection),
        archived: true,
        run: () => {
          click(archivedRow);
          click(track);
          checkSelected('B');
        },
      },
      {
        name: 'CONTROL direct resume',
        red: '',
        loc: live(sub),
        archived: false,
        run: () => {
          click('[data-resume-btn]');
          checkSub();
        },
      },
      {
        name: 'CONTROL normal live -> analysis -> live retains changed selection and instance',
        red: '',
        loc: live(ownSelection),
        archived: false,
        run: () => {
          click('[data-resume-btn]');
          checkSelected('B');
          click('[data-slot="C"]');
          checkSelected('C');
          const node = visible('[data-slot="C"]');
          click(detail);
          click(track);
          checkSelected('C');
          expect(visible('[data-slot="C"]') === node, 'ordinary navigation remounted the live view');
        },
      },
    ];
    const lines: string[] = [];
    let pass = 0,
      expectedRed = 0,
      unexpected = 0;
    for (const lang of ['en', 'de'] as const)
      for (const test of cases) {
        try {
          await start(lang, test.loc, test.archived);
          const before = memory.get(MATCH)!;
          test.run();
          await tick();
          checkUnchanged(before);
          lines.push(`PASS ${lang} ${test.name}`);
          pass++;
        } catch (error) {
          if (error instanceof AssertionFailure && test.red && error.message === test.red) {
            lines.push(`EXPECTED RED ${lang} ${test.name}: ${error.message}`);
            expectedRed++;
          } else {
            lines.push(`UNEXPECTED ${lang} ${test.name}: ${String(error)}`);
            unexpected++;
          }
        } finally {
          unmount();
          result.textContent = lines.join('\n');
        }
      }
    const verdict =
      unexpected === 0 && expectedRed === 8 && pass === 4
        ? 'BASELINE RED PASS'
        : unexpected === 0 && expectedRed === 0 && pass === 12
          ? 'PATCH GREEN PASS'
          : 'STOP - unexpected result';
    result.textContent =
      lines.join('\n') + `\n\n${verdict}: ${pass} pass, ${expectedRed} expected red, ${unexpected} unexpected`;
  } finally {
    dispose();
  }
}
main().catch((error) => {
  result.textContent = 'STOP: ' + String(error);
});
