import { createRoot, type Root } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { makeGame, point } from '../fixtures/game';
import type { GameState } from '../../src/contracts/match';
import type { OppLineup } from '../../src/contracts/lineup';
import '../../src/app/index.css';

const mount = document.getElementById('mount')!;
const result = document.getElementById('result')!;
const memory = new Map<string, string>();
const lines: string[] = [];
const key = 'indoorstats_match';
let failWrite = false;
function log(label: string, value: unknown) {
  lines.push(label + ' ' + JSON.stringify(value));
  result.textContent = lines.join('\n');
}
function expect(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}
function stored(): GameState {
  const raw = memory.get(key);
  expect(raw, 'No synthetic active match');
  return JSON.parse(raw);
}
function visible(selector: string) {
  return [...mount.querySelectorAll<HTMLElement>(selector)].find(
    (el) => el.getClientRects().length > 0 && !el.closest('.hidden'),
  );
}
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
async function click(selector: string) {
  for (let i = 0; i < 80; i++) {
    const button = visible(selector);
    if (button instanceof HTMLButtonElement && !button.disabled) {
      flushSync(() => button.click());
      await wait(400);
      return;
    }
    await wait(50);
  }
  throw new Error('Unavailable ' + selector + '; visible text: ' + mount.innerText.slice(0, 1000));
}
function expectNavigation(back: string, next: string) {
  const footer = visible('[data-setup-actions]');
  expect(footer, 'Navigation footer missing');
  const buttons = [...footer.querySelectorAll('button')];
  expect(buttons.length === 2, 'Expected exactly two navigation buttons');
  const [previous, forward] = buttons;
  expect(previous.textContent === back && forward.textContent === next, 'Incorrect navigation labels');
  expect(previous.firstElementChild?.classList.contains('lucide-chevron-left'), 'Back arrow missing');
  expect(forward.firstElementChild?.classList.contains('lucide-chevron-right'), 'Forward arrow missing');
  const bounds = footer.getBoundingClientRect();
  expect(
    previous.getBoundingClientRect().left < bounds.left + bounds.width / 2 &&
      forward.getBoundingClientRect().right > bounds.left + bounds.width / 2,
    'Navigation not aligned to corners',
  );
}
async function selectPlayer(side: 'own' | 'opponent', number: number) {
  const name = side === 'own' ? 'Own ' : 'Opponent ';
  await click('[data-lineup-player-card="' + side + '"]:has([title="' + name + number + '"])');
}

async function main() {
  expect(location.origin === 'http://127.0.0.1:41731', 'Dedicated loopback required');
  const storage: Storage = {
    getItem: (k) => memory.get(k) ?? null,
    setItem: (k, v) => {
      if (failWrite && k === key) throw new DOMException('Synthetic quota failure', 'QuotaExceededError');
      memory.set(k, String(v));
    },
    removeItem: (k) => {
      memory.delete(k);
    },
    clear: () => {
      memory.clear();
    },
    key: (i) => [...memory.keys()][i] ?? null,
    get length() {
      return memory.size;
    },
  };
  Object.defineProperty(window, 'localStorage', { configurable: true, value: storage });
  const [{ default: App }, { openLocalData }, { setLang }] = await Promise.all([
    import('../../src/app/App'),
    import('../../src/infrastructure/persistence/storage'),
    import('../../src/shared/i18n/i18n'),
  ]);
  setLang('en');
  const roles = ['setter', 'outside', 'middle', 'opposite', 'outside', 'middle', 'outside', 'libero'] as const;
  const players = roles.map((role, i) => ({
    id: 'own-' + (i + 1),
    name: 'Own ' + (i + 1),
    number: String(i + 1),
    role,
  }));
  const opponentRoster = roles.map((role, i) => ({
    id: 'opp-' + (i + 1),
    name: 'Opponent ' + (i + 1),
    number: String(i + 1),
    role,
  }));
  const ownLineup = {
    positions: players.slice(0, 6).map((p) => p.id),
    firstServe: 'opponent' as const,
    liberoId: 'own-8',
    liberoReplaces: ['own-3', 'own-6'],
  };
  const opponentLineup: OppLineup = {
    nums: ['1', '2', '3', '4', '5', '6'],
    roles: ['S', 'OH', 'MB', 'OPP', 'OH', 'MB'],
    libero: { mode: 'none', rec: '', def: '', replaces: [] },
    capture: { kind: 'start' },
  };
  const seed = (): GameState => ({
    ...makeGame(),
    matchId: 'synthetic-136',
    teamName: 'Own',
    opponentName: 'Opponent',
    players,
    oppRoster: opponentRoster,
    oppScout: true,
    lineups: {},
    oppLineups: {},
    templateLineup: null,
  });
  let root: Root | undefined;
  function unmount() {
    if (root) {
      flushSync(() => root!.unmount());
      root = undefined;
    }
  }
  async function resume() {
    unmount();
    const local = openLocalData();
    expect(!local.invalid && local.isLifecycleCurrent(), 'Invalid isolated match');
    root = createRoot(mount);
    flushSync(() => root!.render(<App local={local} testTeamInitialization="ready" />));
    await click('[data-resume-btn]');
  }
  async function start(state: GameState) {
    unmount();
    memory.clear();
    memory.set(key, JSON.stringify({ ...state, archivedMatches: [] }));
    await resume();
  }

  try {
    setLang('de');
    await start(seed());
    expectNavigation('Start', 'Eigene Startaufstellung \u00b7 Own');
    await click('[data-preparation-team="own"]');
    expectNavigation('Satzübersicht', 'Aufstellung bestätigen');
    setLang('en');
    await start(seed());
    expectNavigation('Home', 'Own starting lineup \u00b7 Own');
    expect(
      mount.querySelectorAll('[data-preparation-team="own"] [data-pos]').length === 6,
      'Own team card does not show six positions',
    );
    expect(
      mount.querySelectorAll('[data-preparation-team="opponent"] [data-opp-pos]').length === 6,
      'Opponent team card does not show six positions',
    );
    expect(!mount.querySelector('[data-preparation-team] button'), 'Nested interactive court tile');
    const width = document.documentElement.clientWidth;
    for (const card of mount.querySelectorAll('[data-preparation-team]')) {
      const rect = card.getBoundingClientRect();
      expect(rect.left >= 0 && rect.right <= width, 'Team card exceeds viewport');
    }
    log('VIEWPORT', width);
    await click('[data-preparation-team="opponent"]');
    expectNavigation('Set overview', 'Own starting lineup \u00b7 Own');
    for (let n = 1; n <= 6; n++) await selectPlayer('opponent', n);
    const beforeFailure = memory.get(key);
    failWrite = true;
    await click('[data-opp-go]');
    expect(
      memory.get(key) === beforeFailure && visible('[data-opp-lineup]'),
      'Failed write confirmed lineup or lost draft',
    );
    failWrite = false;
    await click('[aria-labelledby="app-confirm-message"] button:last-child');
    await click('[data-opp-go]');
    expect(
      stored().oppLineups?.[1]?.nums.join(',') === '1,2,3,4,5,6' && !stored().lineups[1],
      'Opponent-first confirmation did not preserve incomplete own state',
    );
    expect(visible('[data-own-lineup]'), 'First confirmation did not open the missing own editor');
    expectNavigation('Set overview', 'Confirm lineup');
    await click('[data-pos="1"]');
    await selectPlayer('own', 1);
    await selectPlayer('own', 2);
    await click('[data-set-overview]');
    expect(visible('[data-set-preparation]'), 'Overview not restored');
    expect(
      visible('[data-preparation-team="own"] [data-pos="1"]')?.textContent?.includes('1'),
      'Own card does not show draft starter',
    );
    expect(
      visible('[data-preparation-team="opponent"] [data-opp-pos="1"]')?.textContent?.includes('Opponent 1'),
      'Opponent card does not show confirmed starter',
    );
    await click('[data-pause-home]');
    const paused = stored().resume?.location;
    expect(
      paused?.page === 'starting' &&
        paused.draft.side === 'overview' &&
        paused.draft.own?.lineup.positions[0] === 'own-1' &&
        paused.draft.own?.lineup.positions[1] === 'own-2',
      'Separate draft was not saved',
    );
    await resume();
    await click('[data-preparation-team="own"]');
    expect(visible('[data-pos="1"]')?.textContent?.includes('1'), 'Own draft lost after reload');
    for (let n = 3; n <= 6; n++) await selectPlayer('own', n);
    await click('[data-lineup-go]');
    expect(
      stored().lineups[1]?.positions.join(',') ===
        players
          .slice(0, 6)
          .map((p) => p.id)
          .join(','),
      'Own confirmation failed',
    );
    // IDS-162: the confirmed own lineup is shown as a sheet first. The set starts only from there.
    expect(
      visible('[data-referee-sheet]') && !visible('[data-nav="track"]'),
      'Own confirmation did not open the lineup sheet',
    );
    expect(
      [...mount.querySelectorAll('[data-sheet-position]')]
        .map((el) => el.getAttribute('data-sheet-position') + ':' + el.children[1].textContent)
        .join(',') === '4:4,3:3,2:2,5:5,6:6,1:1',
      'Lineup sheet shows wrong numbers',
    );
    await click('[data-preparation-next="start"]');
    expect(!visible('[data-set-preparation]') && visible('[data-nav="track"]'), 'Start set did not enter Live');
    log('SET1_OPPONENT_FIRST', { own: stored().lineups[1], opponent: stored().oppLineups?.[1], paused });
    expect(!visible('[data-open-set-preparation]'), 'Redundant standalone overview button');
    await click('[data-open-team="own"]');
    expect(visible('[data-own-lineup]'), 'Own score button did not open own preparation');
    await click('[data-lineup-go]');
    await click('[data-preparation-next="start"]');
    expect(!visible('[data-set-preparation]') && visible('[data-nav="track"]'), 'Reconfirmation failed');
    await click('[data-open-team="opponent"]');
    expect(visible('[data-opp-lineup]'), 'Opponent score button did not open opponent preparation');
    await click('[data-opp-go]');

    const before: GameState = {
      ...seed(),
      lineups: { 1: ownLineup },
      oppLineups: { 1: opponentLineup },
      templateLineup: ownLineup,
      events: [
        ...Array.from({ length: 10 }, (_, i) => point('opp-' + i, 'opponent')),
        ...Array.from({ length: 25 }, (_, i) => point('own-' + i, 'own')),
      ],
    };
    await start(before);
    await click('[data-set-end-confirm]');
    await click('[data-next-set]');
    expect(
      visible('[data-own-lineup] [data-set-tactics]'),
      'Set break did not open the own lineup beside the statistics',
    );
    await click('[data-libero-open]');
    expect(!visible('[data-lineup-mode]'), 'Unexpected additional mode buttons');
    expect(visible('[data-libero-panel]'), 'Original libero panel missing after prefilled lineup');
    await click('[data-libero-reset]');
    await click('[data-pos="1"]');
    expect(visible('[data-lineup-player-card="own"]'), 'Starter selection unavailable after libero reset');
    await selectPlayer('own', 7);
    expect(visible('[data-set-tactics]'), 'Statistics did not return after completing the starting six');
    await click('[data-libero-open]');
    expect(visible('[data-libero-panel]'), 'Libero panel unavailable after completing the starting six');
    await click('[data-libmode="All set"]');
    await click('[data-libero-pick="own-8"]');
    await click('[data-pos="1"]');
    await click('[data-lineup-go]');
    expect(
      visible('[data-referee-sheet]') && !visible('[data-preparation-next="start"]'),
      'Set could start without the opponent lineup',
    );
    await click('[data-preparation-next="opponent"]');
    expect(visible('[data-opp-lineup]'), 'Opponent editor did not open from the lineup sheet');
    expect(
      stored().lineups[2]?.positions[0] === 'own-7' && !stored().oppLineups?.[2],
      'Own change not saved or opponent automatically confirmed',
    );
    await click('[data-opp-pos="1"]');
    await selectPlayer('opponent', 7);
    await click('[data-opp-go]');
    const after = stored();
    expect(after.oppLineups?.[2].nums[0] === '7', 'Opponent change not confirmed');
    expect(after.lineups[2].firstServe === 'own', 'Serve alternation lost');
    expect(
      JSON.stringify(after.lineups[1]) === JSON.stringify(before.lineups[1]) &&
        JSON.stringify(after.oppLineups?.[1]) === JSON.stringify(before.oppLineups?.[1]) &&
        JSON.stringify(after.events) === JSON.stringify(before.events),
      'Prior set data changed',
    );
    expect(visible('[data-opp-court]'), 'Gegnerscouting missing after final confirmation');
    await click('[data-opp-court] [data-opp-num="2"]');
    await click('button[data-code="!"]');
    await click('[data-opp-court] [data-opp-num="3"]');
    await click('button[data-code="kill"]');
    const played = stored();
    await click('[data-open-team="own"]');
    expect(
      visible('[data-live-team="own"]') && !visible('[data-own-lineup]'),
      'Played set exposed the starting editor',
    );
    expect(JSON.stringify(stored().lineups) === JSON.stringify(played.lineups), 'Played set starting lineup changed');
    log('SET2_OWN_FIRST', {
      own: after.lineups[2],
      opponent: after.oppLineups?.[2],
      history: after.setHistory,
      previousEvents: after.events.length,
    });
    log('RESULT', 'PASS');
  } finally {
    unmount();
  }
}
main().catch((error) => log('RESULT', 'FAIL: ' + String(error)));
