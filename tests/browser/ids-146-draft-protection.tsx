import { createRoot, type Root } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { makeGame, point } from '../fixtures/game';
import type { GameState } from '../../src/types';
import type {
  ResumeLocation,
  OwnLineupDraft,
} from '../../src/resumeContext';
import type { SavedMatch } from '../../src/storage';

type Analysis = Extract<ResumeLocation, { page: 'analysis' }>;

const MATCH = 'indoorstats_match';
const memory = new Map<string, string>();
let failWrites = false;

const syntheticStorage = {
  getItem: (key: string) => memory.get(key) ?? null,
  setItem: (key: string, value: string) => {
    if (failWrites && key === MATCH) {
      throw new DOMException('Synthetic quota', 'QuotaExceededError');
    }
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
class LostPausedDraft extends Error {}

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
        if (red && shouldFail && error instanceof LostPausedDraft) {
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

    const rosterDialog = '[aria-labelledby="live-roster-title"]';
    const rosterHome = rosterDialog + ' [data-pause-home]';

    async function openRoster() {
      click('[data-nav="team"]');
      await tick();
      expect(visible(rosterDialog), 'Own match roster missing');
    }

    async function leaveRoster() {
      click(rosterHome);
      await tick();
      await settle();
      expect(visible('[data-home]'), 'Home unavailable');
    }

    function requireCleanLive() {
      requireLive();

      if (visible(rosterDialog)) {
        throw new MissingLive('Clean roster reopened instead of Live');
      }
    }

    function requireDraft() {
      const location = resumeLocation(stored());

      expect(location?.page === 'live'
        && location.editor?.kind === 'roster', 'Real roster draft lost');

      return location.editor.draft;
    }

    function changeOpponent(value: string) {
      const input = visible(rosterDialog + ' [data-setup-opp]');
      expect(input instanceof HTMLInputElement, 'Opponent field missing');

      const setter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype, 'value',
      )?.set;

      expect(setter, 'Native input setter missing');

      flushSync(() => {
        setter.call(input, value);
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });

      expect(input.value === value, 'Input change failed');
    }

    async function resumeArchive(lang: 'en' | 'de', paused: GameState) {
      await start(lang, running('B'), [{
        id: 'A', teamId: null, teamName: 'Synthetic team',
        savedAt: 1000, state: paused,
      }]);

      click('[data-recent]:not([data-current]) [data-recent-resume]');
      await tick();
      click('[aria-labelledby="app-confirm-message"] button:last-child');
      await tick();
      await settle();

      expect(stored().matchId === 'A', 'Wrong match resumed');
      expect(stored().archivedMatches?.some(m => m.id === 'B'),
        'Previous active match lost');
    }

    async function openSavedAnalysis() {
      click('[data-recent][data-current] [data-recent-open]');
      await tick();
      click('[data-nav="quick"]');
      await tick();

      expect(visible('[data-nav="quick"][aria-current="page"]'),
        'Explicit analysis unavailable');
    }

    async function closeRoster() {
      click(rosterDialog + ' footer button:last-child');
      await tick();
      await settle();
      expect(!visible(rosterDialog), 'Roster did not close');
    }

    async function analysisHome() {
      click('[data-nav="home"]');
      await tick();
      await settle();
      expect(visible('[data-home]'), 'Analysis Home failed');
    }

    function assertPreserved(expected: ResumeLocation) {
      const actual = resumeLocation(stored());

      if (JSON.stringify(actual) !== JSON.stringify(expected)) {
        throw new LostPausedDraft(
          'Previously paused resume context was replaced',
        );
      }
    }

    function requireRosterValue(value: string) {
      requireLive();

      expect(visible(rosterDialog), 'Roster not restored');

      const input = visible(rosterDialog + ' [data-setup-opp]');
      expect(input instanceof HTMLInputElement,
        'Opponent input unavailable');

      equal(input.value, value, 'Roster input changed');
    }

    async function seedPausedRoster(lang: 'en' | 'de') {
      const before = running();

      await start(lang, before);
      await resume();
      await openRoster();
      changeOpponent('');
      await leaveRoster();

      const snapshot = resumeLocation(stored());

      expect(snapshot?.page === 'live'
        && snapshot.editor?.kind === 'roster',
        'Initial roster pause did not save its draft');

      equal(snapshot.editor.draft.opponent, '',
        'Initial invalid input not preserved');

      sameCanonical(before);

      return { before, snapshot };
    }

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
      await check(`${lang} saved roster -> Analysis -> Team -> Home`,
        true, async () => {
          const { before, snapshot } = await seedPausedRoster(lang);

          await openSavedAnalysis();
          await openRoster();
          await leaveRoster();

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

      await check(`${lang} saved roster -> Analysis -> Team -> Done`,
        true, async () => {
          const { before, snapshot } = await seedPausedRoster(lang);

          await openSavedAnalysis();
          await openRoster();

          const original = memory.get(MATCH);

          await closeRoster();

          assertPreserved(snapshot);

          expect(memory.get(MATCH) === original,
            'Read-only close wrote match data');

          await analysisHome();

          assertPreserved(snapshot);
          checkReview(analysis('quick', null));

          await resume();
          requireRosterValue('');
          sameCanonical(before);
        });

      await check(`${lang} other editor and selection survive Team Home`,
        true, async () => {
          const before = otherEditorState();

          await start(lang, before);

          const snapshot = resumeLocation(stored());
          expect(snapshot?.page === 'live'
            && snapshot.editor?.kind === 'own',
            'Own editor fixture missing');

          await openSavedAnalysis();
          await openRoster();
          await leaveRoster();

          assertPreserved(snapshot);
          checkReview(analysis('quick', null));

          await reload();
          await resume();

          requireLive();
          expect(visible('[data-own-lineup]'),
            'Previously saved own editor not restored');

          sameCanonical(before);
        });

      await check(`${lang} competing roster autosave cannot replace draft`,
        true, async () => {
          const { before, snapshot } = await seedPausedRoster(lang);

          await openSavedAnalysis();
          await openRoster();

          const original = memory.get(MATCH);

          const plus = visible(rosterDialog + ' button[aria-label="+"]');
          expect(plus instanceof HTMLButtonElement,
            'Substitution control missing');

          flushSync(() => plus.click());
          await tick();

          assertPreserved(snapshot);

          expect(plus.matches(':disabled'),
            'Competing input is not protected');

          expect(memory.get(MATCH) === original,
            'Competing autosave modified stored match');

          await leaveRoster();
          assertPreserved(snapshot);

          await resume();
          requireRosterValue('');
          equal(stored().subLimit, before.subLimit,
            'Substitution limit changed');

          sameCanonical(before);
        });

      await check(`${lang} protected draft survives quota failure and retry`,
        true, async () => {
          const { before, snapshot } = await seedPausedRoster(lang);

          await openSavedAnalysis();
          await openRoster();

          const original = memory.get(MATCH);

          try {
            failWrites = true;

            click(rosterHome);
            await tick();

            expect(memory.get(MATCH) === original,
              'Failed pause modified storage');
            expect(!visible('[data-home]'),
              'Failed pause navigated Home');
            expect(visible(rosterDialog),
              'Failed pause removed editor');

            failWrites = false;

            click('[aria-labelledby="app-confirm-message"] button:last-child');
            await tick();
            await settle();

            expect(visible('[data-home]'), 'Retry failed');

            assertPreserved(snapshot);
            checkReview(analysis('quick', null));

            await reload();
            await resume();
            requireRosterValue('');
          } finally {
            failWrites = false;
          }

          sameCanonical(before);
        });

      await check(`${lang} saved rally editor survives Team Home`,
        true, async () => {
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

          expect(snapshot?.page === 'live'
            && snapshot.selection?.editor?.kind === 'quick',
            'Rally editor fixture missing');

          await openSavedAnalysis();
          await openRoster();
          await leaveRoster();

          assertPreserved(snapshot);
          checkReview(analysis('quick', null));
          sameCanonical(before);
        });

      await check(`${lang} CONTROL clean explicit analysis -> Team -> Live`,
        false, async () => {
          const before = running();

          await start(lang, before);
          await openSavedAnalysis();
          await openRoster();

          const plus = visible(rosterDialog + ' button[aria-label="+"]');
          expect(plus instanceof HTMLButtonElement
            && !plus.matches(':disabled'),
            'Clean roster incorrectly protected');

          await leaveRoster();
          await resume();

          requireCleanLive();
          checkReview(analysis('quick', null));
          sameCanonical(before);
        });

      await check(`${lang} CONTROL actual resumed draft successfully saved`,
        false, async () => {
          const { before } = await seedPausedRoster(lang);

          await resume();
          requireRosterValue('');

          changeOpponent('Synthetic repaired');
          await closeRoster();

          equal(stored().opponentName, 'Synthetic repaired',
            'Actual roster save lost');

          const saved = resumeLocation(stored());
          expect(!(saved?.page === 'live'
            && saved.editor?.kind === 'roster'),
            'Confirmed roster draft was not consumed');

          await analysisHome();
          await resume();

          requireCleanLive();

          equal(stored().opponentName, 'Synthetic repaired',
            'Confirmed change lost after resume');

          sameCanonical(before);
        });

      await check(`${lang} CONTROL actual resumed draft reverted and confirmed`,
        false, async () => {
          const { before } = await seedPausedRoster(lang);

          await resume();
          requireRosterValue('');

          changeOpponent(before.opponentName);
          await closeRoster();

          const saved = resumeLocation(stored());
          expect(!(saved?.page === 'live'
            && saved.editor?.kind === 'roster'),
            'Explicitly confirmed clean draft remained');

          await analysisHome();
          await resume();

          requireCleanLive();
          sameCanonical(before);
        });

      await check(`${lang} CONTROL explicit analysis without Team`,
        false, async () => {
          const { before, snapshot } = await seedPausedRoster(lang);

          await openSavedAnalysis();
          await analysisHome();

          assertPreserved(snapshot);
          checkReview(analysis('quick', null));

          await resume();
          requireRosterValue('');
          sameCanonical(before);
        });

      await check(`${lang} CONTROL stale storage remains protected`,
        false, async () => {
          await seedPausedRoster(lang);
          await openSavedAnalysis();
          await openRoster();

          const external = JSON.stringify({
            ...stored(),
            opponentName: 'External synthetic change',
          });

          memory.set(MATCH, external);

          click(rosterHome);
          await tick();

          expect(memory.get(MATCH) === external,
            'Stale pause overwrote external update');
          expect(!visible('[data-home]'),
            'Stale pause navigated Home');
          expect(visible(rosterDialog),
            'Stale pause removed editor');
        });

      await check(`${lang} CONTROL other editor survives Team Done`,
        false, async () => {
          const before = otherEditorState();

          await start(lang, before);

          const snapshot = resumeLocation(stored());
          expect(snapshot, 'Other editor fixture missing');

          await openSavedAnalysis();
          await openRoster();

          await closeRoster();

          assertPreserved(snapshot);

          await analysisHome();
          assertPreserved(snapshot);

          await resume();

          requireLive();
          expect(visible('[data-own-lineup]'),
            'Other editor no longer restored');

          sameCanonical(before);
        });
    }
    const success = red
      ? pass === 12 && expectedRed === 12 && unexpected === 0
      : pass === 24 && expectedRed === 0 && unexpected === 0;

    result.textContent = lines.join('\n') +
      `\n\n${pass} PASS / ${expectedRed} EXPECTED RED / ${unexpected} UNEXPECTED\n` +
      (success
        ? `MANUAL-B07 ${red ? 'BASELINE RED' : 'GREEN'} PASS`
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