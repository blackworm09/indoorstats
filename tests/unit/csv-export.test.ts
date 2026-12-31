import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getLang, setLang, t, type Lang } from '../../src/shared/i18n/i18n';
import { attackByPhase, historyLog, passRows, serveRows } from '../../src/application/analysis/analysis';
import { createMatchCsv } from '../../src/features/export/matchCsv';
import { deliverCsv } from '../../src/infrastructure/export/browserCsv';
import { formatMatchDate } from '../../src/domain/match/matchDate';
import type { GameState } from '../../src/contracts/match';
import type { MatchEvent } from '../../src/contracts/events';
import { attack, makeGame, point } from '../fixtures/game';

const now = new Date('2026-03-08T23:59:58Z');
const start = Date.parse('2026-03-07T18:04:05Z');

const empty = { ...makeGame(), players: [], lineups: {}, matchDate: '', opponentName: '' };
const events: MatchEvent[] = [
  {
    kind: 'stat',
    skill: 'serve',
    id: 'serve',
    playerId: 'B',
    set: 1,
    timestamp: start,
    pos: 1,
    rot: 1,
    point: null,
    grade: 'zero',
    code: '!',
    oppPass: '+',
    oppPassNum: '12',
  },
  {
    kind: 'oppAttack',
    id: 'opp-kill',
    set: 1,
    timestamp: start + 1000,
    num: '12',
    slot: 1,
    cat: 'OH',
    rot: 2,
    code: 'kill',
    pass: '+',
  },
  { ...point('their-point', 'opponent'), reason: 'opp_attack_point', timestamp: start + 2000 },
  {
    kind: 'stat',
    skill: 'pass',
    id: 'pass',
    playerId: 'B',
    set: 1,
    timestamp: start + 3000,
    pos: 5,
    rot: 1,
    point: null,
    grade: 'plus',
    code: '#',
    rallyId: 'receive',
  },
  { ...attack('own-kill', 'kill', 'own'), timestamp: start + 4000, pos: 2, rot: 1, rallyId: 'receive' },
  { ...attack('own-recycle', 'rec'), timestamp: start + 5000, pos: 4, rot: 2, recycle: true },
  {
    kind: 'oppAttack',
    id: 'opp-block',
    set: 1,
    timestamp: start + 6000,
    num: '8',
    slot: 3,
    cat: 'MB',
    rot: 2,
    code: 'blk',
    pass: '-',
  },
  {
    kind: 'oppAttack',
    id: 'unknown-attacker',
    set: 1,
    timestamp: start + 7000,
    num: '',
    slot: null,
    cat: null,
    rot: null,
    code: 'play',
  },
  { kind: 'sub', id: 'sub', set: 1, timestamp: start + 8000, inId: 'D', outId: 'B', counts: true },
  { kind: 'timeout', id: 'timeout', set: 1, timestamp: start + 9000, team: 'own' },
];
const played: GameState = {
  ...makeGame(events),
  matchDate: '2026-03-07',
  opponentName: '  Ünicode 東京 / 42! ',
  alertLog: [{ id: 'alert', set: 1, time: start + 4500, own: 1, opponent: 1, text: 'Synthetic, alert' }],
};
played.players[0] = { ...played.players[0], name: 'Éva' };
played.players[1] = { ...played.players[1], name: '', number: '' };

const archived: GameState = {
  ...played,
  matchId: 'synthetic-archive',
  opponentName: 'Archiv – Øst',
  sets: { own: 2, opponent: 0 },
  setHistory: [
    { own: 25, opponent: 20 },
    { own: 25, opponent: 19 },
  ],
  events: [...events, { ...point('second-set', 'own', 2), timestamp: start + 12000 }],
};

// SHA-256 of the full File bytes. IDS-156 base 7eea47b28522afbc231be71b373ef5758143f97e,
// updated in IDS-124: free-text cells are now quoted, metadata lines are single cells and
// event texts keep their commas. All statistic cells are unchanged when parsed (see IDS-124 PR).
const goldenCases = [
  {
    name: 'empty EN with UTC fallback',
    state: empty,
    lang: 'en',
    locale: 'en-US',
    fileName: 'IndoorStats_2026-03-08_Opponent.csv',
    hash: '10532f80265cb856c0ef3e1825524d57fe71783813cbc554d4c5eb2b4ea3f567',
  },
  {
    name: 'played EN with Unicode and opponent scouting',
    state: played,
    lang: 'en',
    locale: 'en-US',
    fileName: 'IndoorStats_2026-03-07_Ünicode_東京_42.csv',
    hash: 'd2da7521c1d94676971fdf2a1c05dcb296d9278b21ead6f203e3b321ad07e236',
  },
  {
    name: 'played DE with the same match and a different time format',
    state: played,
    lang: 'de',
    locale: 'de-DE',
    fileName: 'IndoorStats_2026-03-07_Ünicode_東京_42.csv',
    hash: '7226727973fdac3aeebe63e0dcbba7fef2711554a500872e4a0f3adac3f870f0',
  },
  {
    name: 'archived DE with scores from two sets',
    state: archived,
    lang: 'de',
    locale: 'de-DE',
    fileName: 'IndoorStats_2026-03-07_Archiv_Øst.csv',
    hash: '1873e82c04de695b1187e05b60d5901b0210afd14020aad326c6677f46923cf5',
  },
] satisfies { name: string; state: GameState; lang: Lang; locale: string; fileName: string; hash: string }[];

const originalLanguage = getLang();
afterEach(() => {
  setLang(originalLanguage);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('IDS-156 CSV bytes from the pre-extraction export', () => {
  it.each(goldenCases)('$name', ({ state, lang, locale, fileName, hash }) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(now);
    setLang(lang);

    const timeZone = 'Europe/Berlin';
    const dateString = Date.prototype.toLocaleDateString;
    const timeString = Date.prototype.toLocaleTimeString;
    vi.spyOn(Date.prototype, 'toLocaleDateString').mockImplementation(function (this: Date, locales, options) {
      return dateString.call(this, locales, { ...options, timeZone });
    });
    vi.spyOn(Date.prototype, 'toLocaleTimeString').mockImplementation(function (this: Date, locales, options) {
      return timeString.call(this, Array.isArray(locales) && !locales.length ? locale : locales, {
        ...options,
        timeZone,
      });
    });

    const csv = createMatchCsv(state, {
      matchDateLabel: formatMatchDate(state.matchDate),
      getFallbackFileDate: () => new Date().toISOString(),
      passing: passRows(state, null),
      serving: serveRows(state, null),
      attackPhases: attackByPhase(state, null),
      history: historyLog(state, null),
      alertLabel: t('Alert'),
      formatEventTime: (time) =>
        new Date(time).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
    });
    const bytes = Buffer.from(csv.contents, 'utf8');
    expect(csv.fileName).toBe(fileName);
    expect([...bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(bytes.includes(13)).toBe(false);
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(hash);
  });
});

it.each([
  { matchDate: '', expectedDate: '2026-03-09', clockReads: 1 },
  { matchDate: '2026-03-07', expectedDate: '2026-03-07', clockReads: 0 },
])(
  'uses $expectedDate for the file with match date "$matchDate" across UTC midnight',
  ({ matchDate, expectedDate, clockReads }) => {
    const state = { ...makeGame([point('midnight', 'own')]), matchDate };
    let isoTime = '2026-03-08T23:59:59.999Z';
    const getFallbackFileDate = vi.fn(() => isoTime);
    const result = createMatchCsv(state, {
      matchDateLabel: '',
      getFallbackFileDate,
      passing: [],
      serving: [],
      attackPhases: [],
      history: historyLog(state, null),
      alertLabel: 'Alert',
      formatEventTime: () => {
        isoTime = '2026-03-09T00:00:00.001Z';
        return '00:00:00';
      },
    });

    expect(result.fileName).toBe(`IndoorStats_${expectedDate}_Synthetic_opponent.csv`);
    expect(getFallbackFileDate).toHaveBeenCalledTimes(clockReads);
  },
);

const csv = {
  fileName: 'IndoorStats_2026-03-07_Ünicode.csv',
  title: 'IndoorStats · vs Ünicode · Sat, Mar 7, 2026',
  contents: '\ufeffOpponent: Ünicode\n',
};

function fakeDownload() {
  const calls: string[] = [];
  const anchor = {
    href: '',
    download: '',
    click: vi.fn(() => calls.push('click')),
    remove: vi.fn(() => calls.push('remove')),
  };
  const createElement = vi.fn(() => {
    calls.push('create');
    return anchor;
  });
  const appendChild = vi.fn(() => calls.push('append'));
  const createObjectURL = vi.fn<(file: File) => string>(() => {
    calls.push('url');
    return 'blob:synthetic';
  });
  const revokeObjectURL = vi.fn<(url: string) => number>(() => calls.push('revoke'));
  const setTimeout = vi.fn((callback: () => void, delay: number) => globalThis.setTimeout(callback, delay));
  vi.stubGlobal('document', { createElement, body: { appendChild } });
  vi.stubGlobal('URL', { createObjectURL, revokeObjectURL });
  vi.stubGlobal('window', { setTimeout });
  return { calls, anchor, createElement, appendChild, createObjectURL, revokeObjectURL, setTimeout };
}

describe('IDS-156 browser CSV delivery', () => {
  it.each(['shared', 'cancelled'])('prefers file sharing when %s', async (result) => {
    const download = fakeDownload();
    const canShare = vi.fn<(data: ShareData) => boolean>().mockReturnValue(true);
    const share = vi
      .fn<(data: ShareData) => Promise<void>>()
      .mockImplementation(() =>
        result === 'shared' ? Promise.resolve() : Promise.reject(new DOMException('Cancelled', 'AbortError')),
      );
    vi.stubGlobal('navigator', { canShare, share });

    deliverCsv(csv);
    await Promise.resolve();

    expect(canShare).toHaveBeenCalledExactlyOnceWith({ files: [expect.any(File)] });
    const file = canShare.mock.calls[0][0].files![0];
    expect(share).toHaveBeenCalledExactlyOnceWith({ files: [file], title: csv.title });
    expect(share.mock.calls[0][0].files![0]).toBe(file);
    expect(file.name).toBe(csv.fileName);
    expect(file.type).toBe('text/csv');
    expect(Buffer.from(await file.arrayBuffer())).toEqual(Buffer.from(csv.contents));
    expect(download.calls).toEqual([]);
  });

  it.each(['absent', 'false'])('downloads when canShare is %s', async (support) => {
    vi.useFakeTimers();
    const download = fakeDownload();
    const share = vi.fn();
    const canShare = support === 'false' ? vi.fn().mockReturnValue(false) : undefined;
    vi.stubGlobal('navigator', { canShare, share });

    deliverCsv(csv);

    expect(share).not.toHaveBeenCalled();
    const file = download.createObjectURL.mock.calls[0][0];
    if (canShare) expect(canShare).toHaveBeenCalledExactlyOnceWith({ files: [file] });
    expect(file.name).toBe(csv.fileName);
    expect(file.type).toBe('text/csv');
    expect(Buffer.from(await file.arrayBuffer())).toEqual(Buffer.from(csv.contents));
    expect(download.createElement).toHaveBeenCalledExactlyOnceWith('a');
    expect(download.appendChild).toHaveBeenCalledExactlyOnceWith(download.anchor);
    expect(download.anchor.href).toBe('blob:synthetic');
    expect(download.anchor.download).toBe(csv.fileName);
    expect(download.calls).toEqual(['url', 'create', 'append', 'click', 'remove']);
    expect(download.setTimeout).toHaveBeenCalledExactlyOnceWith(expect.any(Function), 1000);

    vi.advanceTimersByTime(999);
    expect(download.revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(download.revokeObjectURL).toHaveBeenCalledExactlyOnceWith('blob:synthetic');
  });
});
