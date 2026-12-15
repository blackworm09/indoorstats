import { flushSync } from 'react-dom';
import { createRoot, type Root } from 'react-dom/client';
import type { GameState } from '../../src/types';
import { makeGame } from '../fixtures/game';
import '../../src/index.css';

const matchKey = 'indoorstats_match';
const memory = new Map<string, string>();
let failMatchWrite = false;
const syntheticStorage: Storage = {
  getItem: key => memory.get(key) ?? null,
  setItem: (key, value) => {
    if (key === matchKey && failMatchWrite) throw new DOMException('Synthetic quota failure', 'QuotaExceededError');
    memory.set(key, value);
  },
  removeItem: key => { memory.delete(key); },
  clear: () => { memory.clear(); },
  key: index => [...memory.keys()][index] ?? null,
  get length() { return memory.size; },
};

async function setup() {
  if (location.origin !== 'http://127.0.0.1:41731') {
    throw new Error('Dedicated loopback origin required');
  }
  Object.defineProperty(window, 'localStorage', { configurable: true, value: syntheticStorage });
  if (window.localStorage !== syntheticStorage) throw new Error('Synthetic storage isolation failed');

  const [{ default: App }, { openLocalData }, { setLang }] = await Promise.all([
    import('../../src/App'), import('../../src/storage'), import('../../src/i18n'),
  ]);
  let root: Root | undefined;

  function reload() {
    if (root) flushSync(() => root!.unmount());
    const local = openLocalData();
    if (local.invalid || !local.isLifecycleCurrent()) throw new Error('Synthetic fixture rejected');
    root = createRoot(document.getElementById('mount')!);
    flushSync(() => root!.render(<App local={local} testTeamInitialization="ready" />));
  }

  function start(lang: 'en' | 'de', scout: boolean) {
    if (root) {
      flushSync(() => root!.unmount());
      root = undefined;
    }
    failMatchWrite = false;
    memory.clear();
    setLang(lang);
    document.documentElement.lang = lang;
    const base = makeGame();
    const state: GameState = {
      ...base,
      matchId: 'synthetic-r3a',
      lineups: { 1: { ...base.lineups[1], firstServe: 'own' } },
      oppScout: scout,
      ...(scout ? {
        oppLineups: { 1: {
          nums: ['11', '12', '13', '14', '15', '16'],
          roles: ['S', 'OH', 'MB', 'OPP', 'OH', 'MB'],
          libero: { mode: 'none', rec: '', def: '', replaces: [] },
          capture: { kind: 'start' },
        } },
      } : {}),
      resume: { version: 1, matchId: 'synthetic-r3a', set: 1, location: { page: 'live' } },
    };
    const archived: GameState = {
      ...base,
      matchId: 'synthetic-archive',
      opponentName: 'Synthetic archive opponent',
      lineups: { 1: { ...base.lineups[1], firstServe: null } },
      resume: { version: 1, matchId: 'synthetic-archive', set: 1, location: { page: 'live' } },
    };
    memory.set(matchKey, JSON.stringify({
      ...state,
      archivedMatches: [{
        id: archived.matchId, teamId: null, teamName: 'Synthetic team', savedAt: 1000, state: archived,
      }],
    }));
    reload();
  }

  function state(): GameState {
    const raw = memory.get(matchKey);
    if (!raw) throw new Error('Synthetic match missing');
    return JSON.parse(raw);
  }

  return { start, reload, state, failWrites: (fail: boolean) => { failMatchWrite = fail; } };
}

Object.assign(window, { rallyCheck: setup() });
