import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { makeGame, point } from '../fixtures/game';
import type { GameState } from '../../src/contracts/match';
import '../../src/app/index.css';

// IDS-146 B04 synthetic storage and opponent roster, with the B03 set-end path.
const memory = new Map<string, string>();
const key = 'indoorstats_match';
const mount = document.getElementById('mount')!;
const result = document.getElementById('result')!;
const lines: string[] = [];
const log = (label: string, value: unknown) => {
  lines.push(label + ' ' + JSON.stringify(value));
  result.textContent = lines.join('\n');
};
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
const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
async function waitFor(selector: string) {
  for (let i = 0; i < 80; i++) {
    const el = visible(selector);
    if (el) return el;
    await delay(50);
  }
  throw new Error('Missing ' + selector + '; visible text: ' + mount.innerText.slice(0, 1000));
}
async function click(selector: string) {
  const el = await waitFor(selector);
  expect(el instanceof HTMLButtonElement && !el.disabled, 'Unavailable ' + selector);
  flushSync(() => el.click());
  await delay(500);
}
async function main() {
  expect(location.origin === 'http://127.0.0.1:41731', 'Dedicated loopback required');
  const storage: Storage = {
    getItem: (k) => memory.get(k) ?? null,
    setItem: (k, v) => {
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
  expect(window.localStorage === storage, 'Synthetic storage isolation failed');
  const [{ default: App }, { openLocalData }, { setLang }] = await Promise.all([
    import('../../src/app/App'),
    import('../../src/infrastructure/persistence/storage'),
    import('../../src/shared/i18n/i18n'),
  ]);
  setLang('en');
  const events = [
    ...Array.from({ length: 10 }, (_, i) => point('s1-opp-' + i, 'opponent')),
    ...Array.from({ length: 25 }, (_, i) => point('s1-own-' + i, 'own')),
  ];
  const base = makeGame(events);
  const roles = ['setter', 'outside', 'middle', 'opposite', 'outside', 'middle', 'setter'] as const;
  const state: GameState = {
    ...base,
    players: base.players.map((p) => ({ ...p, name: 'Own ' + p.number })),
    matchId: 'synthetic-ids139',
    templateLineup: base.lineups[1],
    oppScout: true,
    oppRoster: roles.map((role, i) => ({
      id: 'opp-' + (i + 1),
      name: 'Opponent ' + (i + 1),
      number: String(i + 1),
      role,
    })),
    oppLineups: {
      1: {
        nums: ['1', '2', '3', '4', '5', '6'],
        roles: ['S', 'OH', 'MB', 'OPP', 'OH', 'MB'],
        libero: { mode: 'none', rec: '', def: '', replaces: [] },
        capture: { kind: 'start' },
      },
    },
    resume: { version: 1, matchId: 'synthetic-ids139', set: 1, location: { page: 'live' } },
  };
  memory.set(key, JSON.stringify({ ...state, archivedMatches: [] }));
  const local = openLocalData();
  expect(!local.invalid && local.isLifecycleCurrent(), 'Synthetic fixture rejected');
  const root = createRoot(mount);
  try {
    flushSync(() => root.render(<App local={local} testTeamInitialization="ready" />));
    await click('[data-resume-btn]');
    await click('[data-set-end-confirm]');
    await click('[data-next-set]');
    await click('[data-lineup-go]');
    expect(visible('[data-opp-lineup]'), 'Symptom 1: opponent editor missing after own confirmation');
    expect(stored().oppScout && !stored().oppLineups?.[2], 'Scouting lost or unconfirmed lineup persisted');
    expect(!visible('[data-manual-end-set]'), 'Live available prematurely');
    // Change slot 1 to an opponent-only reserve, preserving overlapping numbers 2 through 6.
    await click('[data-opp-pos="1"]');
    await click('[data-opp-lineup] button[data-lineup-player-card="opponent"]:has([title="Opponent 7"])');
    await click('[data-opp-go]');
    const afterSetup = stored();
    log('SET2_SETUP', {
      scout: afterSetup.oppScout,
      lineup: afterSetup.oppLineups?.[2],
      own: afterSetup.lineups[2],
      history: afterSetup.setHistory,
    });
    expect(afterSetup.oppScout && afterSetup.oppLineups?.[2]?.nums[0] === '7', 'Symptom 1: wrong saved setup');
    expect(afterSetup.lineups[2]?.firstServe === 'own', 'Expected own serve in set 2');
    function court(label: string) {
      const field = visible('[data-opp-court]');
      expect(field, 'Symptom 2: opponent court missing in ' + label);
      const tiles = [...field.querySelectorAll<HTMLElement>('[data-opp-num]')].map((el) => ({
        num: el.dataset.oppNum,
        slot: el.dataset.oppSlot,
        text: el.textContent,
      }));
      log(label, { heading: visible('section h2')?.textContent, tiles, ownTiles: !!visible('[data-jersey]') });
      expect(
        tiles.length === 6 && tiles.some((t) => t.num === '7') && tiles.some((t) => t.num === '2'),
        'Wrong opponent tiles',
      );
      expect(!visible('[data-jersey]'), 'Symptom 2: own court visible');
    }
    court('RECEPTION_UI');
    await click('[data-opp-court] [data-opp-num="2"]');
    await click('button[data-code="!"]');
    const pending = stored().pending;
    log('RECEPTION_PENDING', pending?.actions);
    const serve = pending?.actions.find((e) => e.kind === 'stat' && e.skill === 'serve');
    expect(
      serve?.kind === 'stat' &&
        serve.set === 2 &&
        serve.oppPassNum === '2' &&
        serve.oppPassSlot === 1 &&
        serve.oppPass === '!',
      'Wrong reception attribution',
    );
    court('ATTACK_UI');
    await click('[data-opp-court] [data-opp-num="3"]');
    await click('button[data-code="kill"]');
    const after = stored();
    const set2 = after.events.filter((e) => e.set === 2);
    log('SET2_EVENTS', set2);
    const persistedServe = set2.find((e) => e.kind === 'stat' && e.skill === 'serve');
    const attack = set2.find((e) => e.kind === 'oppAttack');
    const winner = set2.find((e) => e.kind === 'point');
    expect(
      set2.length === 3 &&
        persistedServe?.kind === 'stat' &&
        persistedServe.oppPassNum === '2' &&
        persistedServe.oppPassSlot === 1 &&
        persistedServe.oppPass === '!' &&
        state.players.some((p) => p.id === persistedServe.playerId),
      'Wrong committed reception',
    );
    expect(
      attack?.kind === 'oppAttack' &&
        attack.num === '3' &&
        attack.slot === 2 &&
        attack.code === 'kill' &&
        attack.pass === '!',
      'Wrong committed opponent attack',
    );
    expect(winner?.kind === 'point' && winner.team === 'opponent', 'Wrong point winner');
    expect(
      JSON.stringify(after.events.filter((e) => e.set === 1)) === JSON.stringify(state.events),
      'Earlier events changed',
    );
    expect(
      JSON.stringify(after.oppLineups?.[1]) === JSON.stringify(state.oppLineups?.[1]),
      'Earlier opponent lineup changed',
    );
    expect(JSON.stringify(after.lineups[1]) === JSON.stringify(state.lineups[1]), 'Earlier own lineup changed');
    expect(JSON.stringify(after.setHistory) === JSON.stringify([{ own: 25, opponent: 10 }]), 'Set history changed');
    log('HISTORY', { events: events.length, score: after.setHistory, unchanged: true });
    log('RESULT', 'PASS');
  } finally {
    flushSync(() => root.unmount());
  }
}
main().catch((error) => log('RESULT', 'FAIL: ' + String(error)));
