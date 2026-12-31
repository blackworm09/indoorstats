import { createRoot, type Root } from 'react-dom/client';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { makeGame, point } from '../fixtures/game';
import type { GameState, SavedMatch } from '../../src/contracts/match';
import type { ResumeLocation, OwnLineupDraft } from '../../src/contracts/resume';

export type Analysis = Extract<ResumeLocation, { page: 'analysis' }>;

export const MATCH = 'indoorstats_match';
export const memory = new Map<string, string>();
let failWrites = false;
let quotaMessage = 'Synthetic quota';
let writes = 0;
export function setFailWrites(value: boolean, message = 'Synthetic quota') {
  failWrites = value;
  quotaMessage = message;
}
export function writeCount() {
  return writes;
}
export function resetWriteCount() {
  writes = 0;
}

const syntheticStorage = {
  getItem: (key: string) => memory.get(key) ?? null,
  setItem: (key: string, value: string) => {
    if (failWrites && key === MATCH) {
      throw new DOMException(quotaMessage, 'QuotaExceededError');
    }
    memory.set(key, String(value));
    if (key === MATCH) writes++;
  },
  removeItem: (key: string) => {
    memory.delete(key);
  },
  clear: () => {
    memory.clear();
  },
  key: (i: number) => [...memory.keys()][i] ?? null,
  get length() {
    return memory.size;
  },
};

export const result = document.getElementById('result')!;
export const mount = document.getElementById('mount')!;
export const red = new URLSearchParams(location.search).get('phase') === 'red';

export class MissingLive extends Error {}
export class LostPausedDraft extends Error {}

export function expect(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}

export function equal(actual: unknown, expected: unknown, message: string) {
  expect(JSON.stringify(actual) === JSON.stringify(expected), message + ': ' + JSON.stringify(actual));
}

export function visible(selector: string): HTMLElement | undefined {
  return [...mount.querySelectorAll<HTMLElement>(selector)].find(
    (el) => el.getClientRects().length > 0 && !el.closest('.hidden'),
  );
}

export function click(selector: string) {
  const el = visible(selector);
  expect(el instanceof HTMLButtonElement && !el.disabled, 'Unavailable button: ' + selector);
  flushSync(() => el.click());
}

export const tick = () =>
  new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

export const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 450));

export function analysis(mode: 'quick' | 'detail', filter: number | null, betweenSets = false): Analysis {
  return { page: 'analysis', mode, filter, betweenSets };
}

export function withResume(state: GameState, saved: ResumeLocation): GameState {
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

export function running(id = 'A'): GameState {
  return {
    ...makeGame([point('played-' + id, 'opponent')]),
    matchId: id,
    opponentName: 'Synthetic ' + id,
    oppScout: false,
  };
}

export function ownDraft(): OwnLineupDraft {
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

export function stored(): GameState & { archivedMatches?: SavedMatch[] } {
  const raw = memory.get(MATCH);
  expect(raw, 'No synthetic active match');
  return JSON.parse(raw);
}

export function sameCanonical(before: GameState) {
  const after = stored();
  equal(after.events, before.events, 'Events changed');
  equal(after.sets, before.sets, 'Match result changed');
  equal(after.setHistory, before.setHistory, 'Set history changed');
  equal(after.lineups, before.lineups, 'Confirmed own lineup changed');
  equal(after.oppLineups, before.oppLineups, 'Confirmed opponent lineup changed');
  equal(after.pending, before.pending, 'Pending rally changed');
}

export function requireLive() {
  if (visible('[data-nav="track"][aria-current="page"]')) return;

  if (visible('[data-nav="quick"][aria-current="page"]') || visible('[data-nav="detail"][aria-current="page"]')) {
    throw new MissingLive('Resume opened analysis instead of Live');
  }

  throw new Error('Neither Live nor Analysis is active');
}

export function createBrowserHarness() {
  if (location.hostname !== '127.0.0.1' || location.port !== '41731') {
    throw new Error('STOP: dedicated loopback origin required');
  }

  const original = Object.getOwnPropertyDescriptor(window, 'localStorage');
  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    value: syntheticStorage,
  });

  let root: Root | undefined;

  function unmount() {
    if (root) {
      flushSync(() => root!.unmount());
      root = undefined;
    }
  }

  function dispose() {
    unmount();
    if (original) Object.defineProperty(window, 'localStorage', original);
    else Reflect.deleteProperty(window, 'localStorage');
  }
  function render(element: ReactNode) {
    root = createRoot(mount);
    flushSync(() => root!.render(element));
  }
  if (window.localStorage !== syntheticStorage) {
    dispose();
    throw new Error('Storage isolation failed');
  }
  return { render, unmount, dispose };
}

export function createChecks(unmount: () => void, isExpectedRed: (error: unknown) => boolean) {
  let pass = 0;
  let expectedRed = 0;
  let unexpected = 0;
  const lines: string[] = [];

  async function check(name: string, shouldFail: boolean, run: () => Promise<void>) {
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
      if (red && shouldFail && isExpectedRed(error)) {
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

  function finish(label: string, greenPass: number, redPass: number, redFailures: number) {
    const expected = red ? [redPass, redFailures, 0] : [greenPass, 0, 0];
    const success = [pass, expectedRed, unexpected].every((actual, index) => actual === expected[index]);
    result.textContent =
      lines.join('\n') +
      '\n\n' +
      pass +
      ' PASS / ' +
      expectedRed +
      ' EXPECTED RED / ' +
      unexpected +
      ' UNEXPECTED\n' +
      (success ? label + ' ' + (red ? 'BASELINE RED' : 'GREEN') + ' PASS' : 'STOP: Unexpected test result');
  }
  return { check, finish };
}

export function seedMatch(
  setLang: typeof import('../../src/shared/i18n/i18n').setLang,
  lang: 'de' | 'en',
  state: GameState,
  archives: SavedMatch[] = [],
) {
  memory.clear();
  setLang(lang);
  memory.set(MATCH, JSON.stringify({ ...state, archivedMatches: archives }));
}

export function renderMatch(
  render: (element: ReactNode) => void,
  App: typeof import('../../src/app/App').default,
  openLocalData: typeof import('../../src/infrastructure/persistence/storage').openLocalData,
) {
  const local = openLocalData();
  expect(!local.invalid && local.isLifecycleCurrent(), 'Synthetic fixture rejected');
  render(<App local={local} testTeamInitialization="ready" />);
}

export async function createMatchHarness() {
  const harness = createBrowserHarness();
  try {
    const [{ default: App }, { openLocalData }, { setLang }] = await Promise.all([
      import('../../src/app/App'),
      import('../../src/infrastructure/persistence/storage'),
      import('../../src/shared/i18n/i18n'),
    ]);
    return { ...harness, App, openLocalData, setLang };
  } catch (error) {
    harness.dispose();
    throw error;
  }
}

export async function createResumeHarness(isExpectedRed: (error: unknown) => boolean) {
  const { render, unmount, dispose, App, openLocalData, setLang } = await createMatchHarness();
  try {
    const { resumeLocation, analysisResumeLocation } = await import('../../src/application/resume/resumeContext');

    async function reload() {
      unmount();

      renderMatch(render, App, openLocalData);

      await tick();
      expect(visible('[data-home]'), 'Home unavailable');
    }

    async function start(lang: 'de' | 'en', state: GameState, archives: SavedMatch[] = []) {
      unmount();
      seedMatch(setLang, lang, state, archives);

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

    const { check, finish } = createChecks(unmount, isExpectedRed);

    const rosterDialog = '[aria-labelledby="live-roster-title"]';
    const confirmButton = '[aria-labelledby="app-confirm-message"] [data-action-slot="primary"] button';
    const teamSheet = '[data-live-team="own"]';
    async function openRoster() {
      click('[data-open-team="own"]');
      await tick();
      click(teamSheet + ' [data-team-roster]');
      await tick();
      expect(visible(rosterDialog), 'Own match roster missing');
      expect(!visible(rosterDialog + ' [data-setup-opp]'), 'Match fields leaked into live roster');
    }

    async function leaveRoster() {
      await closeRoster();
      await analysisHome();
    }

    function noTeamInAnalysis() {
      expect(visible('[data-nav="quick"][aria-current="page"]'), 'Quick analysis missing');
      expect(!visible('[data-open-team]') && !visible(rosterDialog), 'Analysis exposed a competing roster');
    }

    function requireCleanLive() {
      requireLive();

      if (visible(rosterDialog)) {
        throw new MissingLive('Clean roster reopened instead of Live');
      }
    }

    function requireDraft() {
      const location = resumeLocation(stored());

      expect(location?.page === 'live' && location.editor?.kind === 'roster', 'Real roster draft lost');

      return location.editor.draft;
    }

    function changeOpponent(value: string) {
      changeInput('[data-setup-opp]', value);
    }
    function changeInput(selector: string, value: string) {
      const input = visible(rosterDialog + ' ' + selector);
      expect(input instanceof HTMLInputElement, 'Roster input missing: ' + selector);

      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;

      expect(setter, 'Native input setter missing');

      flushSync(() => {
        setter.call(input, value);
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });

      expect(input.value === value, 'Input change failed');
    }

    async function resumeArchive(lang: 'en' | 'de', paused: GameState) {
      await start(lang, running('B'), [
        {
          id: 'A',
          teamId: null,
          teamName: 'Synthetic team',
          savedAt: 1000,
          state: paused,
        },
      ]);

      click('[data-recent]:not([data-current]) [data-recent-resume]');
      await tick();
      click(confirmButton);
      await tick();
      await settle();

      expect(stored().matchId === 'A', 'Wrong match resumed');
      expect(
        stored().archivedMatches?.some((m) => m.id === 'B'),
        'Previous active match lost',
      );
    }

    async function openSavedAnalysis() {
      click('[data-recent][data-current] [data-recent-open]');
      await tick();
      click('[data-nav="quick"]');
      await tick();

      expect(visible('[data-nav="quick"][aria-current="page"]'), 'Explicit analysis unavailable');
    }

    async function closeRoster() {
      click(rosterDialog + ' footer [data-action-slot="primary"] button:last-child');
      await tick();
      await settle();
      if (visible('[data-roster-decision="revert-inputs"]')) {
        click('[data-roster-decision="revert-inputs"] [data-action-slot="primary"] button');
        await tick();
        await settle();
      }
      expect(!visible(rosterDialog), 'Roster did not close');
    }

    async function analysisHome() {
      if (visible(teamSheet)) {
        click(teamSheet + ' [data-team-roster] + button[aria-label]');
        await tick();
      }
      click('[data-nav="home"]');
      await tick();
      await settle();
      expect(visible('[data-home]'), 'Analysis Home failed');
    }

    function assertPreserved(expected: ResumeLocation) {
      const actual = resumeLocation(stored());

      if (JSON.stringify(actual) !== JSON.stringify(expected)) {
        throw new LostPausedDraft('Previously paused resume context was replaced');
      }
    }

    function requireRosterValue(value: string) {
      requireLive();

      expect(visible(rosterDialog), 'Roster not restored');

      const input = visible(rosterDialog + ' [data-setup-opp]');
      expect(input instanceof HTMLInputElement, 'Opponent input unavailable');

      equal(input.value, value, 'Roster input changed');
    }

    // IDS-217: match fields only exist in previously saved Resume V1 drafts.
    async function seedPausedRoster(
      lang: 'en' | 'de',
      before = running(),
      opponent = '',
      players = before.players,
      selected = before.players.map((p) => p.id),
    ) {
      const draft = { players, selected, opponent, date: before.matchDate, subLimit: before.subLimit };
      await start(lang, withResume(before, { page: 'live', editor: { kind: 'roster', draft } }));

      const snapshot = resumeLocation(stored());

      expect(
        snapshot?.page === 'live' && snapshot.editor?.kind === 'roster',
        'Initial roster pause did not save its draft',
      );

      equal(snapshot.editor.draft.opponent, opponent, 'Initial invalid input not preserved');

      sameCanonical(before);

      return { before, snapshot };
    }

    return {
      dispose,
      reload,
      start,
      resume,
      resumeLocation,
      checkReview,
      check,
      finish,
      rosterDialog,
      confirmButton,
      noTeamInAnalysis,
      openRoster,
      leaveRoster,
      requireCleanLive,
      requireDraft,
      changeOpponent,
      changeInput,
      resumeArchive,
      openSavedAnalysis,
      closeRoster,
      analysisHome,
      assertPreserved,
      requireRosterValue,
      seedPausedRoster,
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
