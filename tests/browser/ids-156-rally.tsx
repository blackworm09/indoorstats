import { StrictMode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot, type Root } from 'react-dom/client';
import type { GameState } from '../../src/contracts/match';
import type { Team } from '../../src/contracts/lineup';
import { makeGame } from '../fixtures/game';
import '../../src/app/index.css';

const matchKey = 'indoorstats_match';
const legacyKey = 'indoorstats_matches';
const teamsKey = 'indoorstats_teams';
const reloadKey = 'ids-156-r4a-synthetic-reload';
const memory = new Map<string, string>();
let failMatchWrite = false;
let failLegacyWrite = false;
let failTeamWrite = false;
const teamAttempts: Team[][] = [];
const legacyAttempts: string[] = [];
const attempts: string[] = [];
const successfulWrites: string[] = [];
const syntheticStorage: Storage = {
  getItem: (key) => memory.get(key) ?? null,
  setItem: (key, value) => {
    if (key === matchKey) {
      attempts.push(value);
      if (failMatchWrite) throw new DOMException('Synthetic quota failure', 'QuotaExceededError');
    }
    if (key === legacyKey) {
      legacyAttempts.push(value);
      if (failLegacyWrite) throw new DOMException('Synthetic legacy quota failure', 'QuotaExceededError');
    }
    if (key === teamsKey) {
      teamAttempts.push(JSON.parse(value));
      if (failTeamWrite) throw new DOMException('Synthetic team quota failure', 'QuotaExceededError');
    }
    memory.set(key, value);
    if (key === matchKey) successfulWrites.push(value);
  },
  removeItem: (key) => {
    memory.delete(key);
  },
  clear: () => {
    memory.clear();
  },
  key: (index) => [...memory.keys()][index] ?? null,
  get length() {
    return memory.size;
  },
};

async function setup() {
  if (location.origin !== 'http://127.0.0.1:41731') {
    throw new Error('Dedicated loopback origin required');
  }
  Object.defineProperty(window, 'localStorage', { configurable: true, value: syntheticStorage });
  if (window.localStorage !== syntheticStorage) throw new Error('Synthetic storage isolation failed');

  const [{ default: App }, { openLocalData }, { setLang }] = await Promise.all([
    import('../../src/app/App'),
    import('../../src/infrastructure/persistence/storage'),
    import('../../src/shared/i18n/i18n'),
  ]);
  let root: Root | undefined;
  const reloadSnapshot = sessionStorage.getItem(reloadKey);
  if (reloadSnapshot !== null) {
    sessionStorage.removeItem(reloadKey);
    memory.set(matchKey, reloadSnapshot);
    reload();
  }

  function reload(strict = false) {
    if (root) flushSync(() => root!.unmount());
    const local = openLocalData();
    if (local.invalid || !local.isLifecycleCurrent()) throw new Error('Synthetic fixture rejected');
    root = createRoot(document.getElementById('mount')!);
    const app = <App local={local} testTeamInitialization="ready" />;
    flushSync(() => root!.render(strict ? <StrictMode>{app}</StrictMode> : app));
  }

  function start(
    lang: 'en' | 'de',
    scout: boolean,
    strict = false,
    archive: 'modern' | 'legacy' | 'completed' = 'modern',
  ) {
    if (root) {
      flushSync(() => root!.unmount());
      root = undefined;
    }
    failMatchWrite = false;
    failLegacyWrite = false;
    failTeamWrite = false;
    teamAttempts.length = 0;
    memory.clear();
    setLang(lang);
    document.documentElement.lang = lang;
    const base = makeGame();
    const state: GameState = {
      ...base,
      matchId: 'synthetic-r3a',
      lineups: { 1: { ...base.lineups[1], firstServe: 'own' } },
      oppScout: scout,
      ...(scout
        ? {
            oppLineups: {
              1: {
                nums: ['11', '12', '13', '14', '15', '16'],
                roles: ['S', 'OH', 'MB', 'OPP', 'OH', 'MB'],
                libero: { mode: 'none', rec: '', def: '', replaces: [] },
                capture: { kind: 'start' },
              },
            },
          }
        : {}),
      resume: { version: 1, matchId: 'synthetic-r3a', set: 1, location: { page: 'live' } },
    };
    const archived: GameState = {
      ...base,
      matchId: 'synthetic-archive',
      opponentName: 'Synthetic archive opponent',
      lineups: { 1: { ...base.lineups[1], firstServe: null } },
      resume: { version: 1, matchId: 'synthetic-archive', set: 1, location: { page: 'live' } },
      ...(archive === 'completed'
        ? {
            sets: { own: 3, opponent: 0 },
            setHistory: Array.from({ length: 3 }, () => ({ own: 25, opponent: 14 })),
          }
        : {}),
    };
    const saved = [{ id: archived.matchId, teamId: null, teamName: 'Synthetic team', savedAt: 1000, state: archived }];
    memory.set(matchKey, JSON.stringify({ ...state, archivedMatches: archive === 'legacy' ? [] : saved }));
    if (archive === 'legacy') memory.set(legacyKey, JSON.stringify(saved));
    legacyAttempts.length = 0;
    attempts.length = 0;
    successfulWrites.length = 0;
    reload(strict);
  }

  function state(): GameState {
    const raw = memory.get(matchKey);
    if (!raw) throw new Error('Synthetic match missing');
    return JSON.parse(raw);
  }

  function startSetup() {
    start('en', false);
    const teams: Team[] = ['own', 'rival', 'other'].map((id, index) => ({
      id,
      name: `Synthetic ${id}`,
      isDefault: index === 0,
      subLimit: 6,
      players: makeGame().players.map((player, slot) => ({
        ...player,
        id: `${id}-${slot + 1}`,
        number: String(index * 10 + slot + 1),
        name: `${id} ${slot + 1}`,
      })),
    }));
    memory.set(teamsKey, JSON.stringify(teams));
    reload();
  }

  return {
    start,
    startSetup,
    reload,
    state,
    failWrites: (fail: boolean) => {
      failMatchWrite = fail;
    },
    failTeamWrites: (fail: boolean) => {
      failTeamWrite = fail;
    },
    teamWrites: () => ({ bytes: memory.get(teamsKey), attempts: [...teamAttempts] }),
    saveSetupTeamTwice: () => clickTwice('[data-opponent-team-roster] [data-setup-actions] button', 'Save team'),
    preserveForPageReload: () => {
      const raw = memory.get(matchKey);
      if (raw === undefined) throw new Error('No synthetic snapshot for page reload');
      sessionStorage.setItem(reloadKey, raw);
    },
    writes: () => ({ attempts: [...attempts], successful: [...successfulWrites] }),
    externalDelete: () => openLocalData().deleteActiveMatch(state().matchId!),
    externalUpdate: () => {
      const other = openLocalData();
      return !!other.active && other.saveActive({ ...other.active, subLimit: 19 });
    },
    noActiveMatch: () => openLocalData().active === null,
    matchBytes: () => memory.get(matchKey),
    legacy: () => ({ bytes: memory.get(legacyKey), attempts: [...legacyAttempts] }),
    failLegacy: (fail: boolean) => {
      failLegacyWrite = fail;
    },
    rotateTwice: () => clickTwice('[data-court-bar="own"] button[aria-label^="+1 "]'),
    increaseLimitTwice: () => clickTwice('[aria-labelledby="live-roster-title"] button[aria-label="+"]'),
    confirmSetupTwice: () => clickTwice('[data-setup] [data-setup-actions] button:has(.lucide-chevron-right)'),
  };

  function clickTwice(selector: string, label?: string) {
    const button = Array.from(document.querySelectorAll<HTMLButtonElement>(selector)).find(
      (button) => label === undefined || button.textContent.trim() === label,
    );
    if (!button) throw new Error('Missing button for ' + selector);
    flushSync(() => {
      button.click();
      button.click();
    });
  }
}

Object.assign(window, { rallyCheck: setup() });
