import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useMatchLifecycle, type MatchConfirmation } from '../../src/application/match/useMatchLifecycle';
import { matchIdentity } from '../../src/shared/formatting/matchIdentity';
import App from '../../src/app/App';
import { Home } from '../../src/features/home/Home';
import { getLang, setLang } from '../../src/shared/i18n/i18n';
import { initialPreparationStep } from '../../src/domain/match/setup';
import { openLocalData } from '../../src/infrastructure/persistence/storage';
import type { SavedMatch, GameState } from '../../src/contracts/match';
import { attack, makeGame, point } from '../fixtures/game';

const MATCH = 'indoorstats_match';
const LEGACY = 'indoorstats_matches';
const prepared = (id: string): GameState => ({
  ...makeGame(),
  matchId: id,
  teamId: 'own',
  teamName: 'Synthetic team',
  opponentName: 'Opponent ' + id,
  lineups: {},
});
const archived = (state: GameState): SavedMatch => ({
  id: state.matchId!,
  teamId: state.teamId!,
  teamName: state.teamName!,
  savedAt: 1,
  state,
});
const ongoing = { ...prepared('running'), lineups: makeGame().lineups, events: [point('recorded', 'own')] };
const finished = { ...prepared('finished'), sets: { own: 3, opponent: 1 } };
const renderHome = (state: GameState, matches: SavedMatch[], lifecycleBlocked = false) =>
  renderToStaticMarkup(
    createElement(Home, {
      state,
      matches,
      lifecycleBlocked,
      onResume: vi.fn(),
      onResumeSaved: vi.fn(),
      onEnd: vi.fn(),
      onDelete: vi.fn(),
      onOpen: vi.fn(),
      onNew: vi.fn(),
      onTeam: vi.fn(),
      onHistory: vi.fn(),
      onSettings: vi.fn(),
    }),
  );
const rows = (html: string): string[] => html.match(/<li[^>]*data-recent[^]*?<\/li>/g) ?? [];

function syntheticStorage(active: GameState, matches: SavedMatch[], failLegacyCleanup = false) {
  const values = new Map([
    [MATCH, JSON.stringify(active)],
    [LEGACY, JSON.stringify(matches)],
  ]);
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (failLegacyCleanup && key === LEGACY) throw new DOMException('Synthetic quota', 'QuotaExceededError');
      values.set(key, value);
    },
  });
  return values;
}

describe('IDS-146 A3 Recent Matches and lifecycle entry points', () => {
  const language = getLang();
  afterEach(() => {
    vi.unstubAllGlobals();
    setLang(language);
  });

  it('IDS-186 confirms the correct game, checks storage again and navigates only on success', () => {
    syntheticStorage(ongoing, [archived(prepared('draft'))]);
    const local = openLocalData();
    const confirm = vi.fn<(dialog: MatchConfirmation) => void>();
    const persistActive = vi.fn().mockReturnValueOnce(false).mockReturnValue(true);
    const onEnded = vi.fn();
    const notify = vi.fn();
    const capture = vi.fn<(api: ReturnType<typeof useMatchLifecycle>) => void>();
    function Harness() {
      capture(
        useMatchLifecycle(
          local,
          {
            gameState: ongoing,
            getSavedState: () => ongoing,
            storageFailed: false,
            persistActive,
            adoptSavedMatch: vi.fn(),
          },
          { confirm, notify, describeMatch: matchIdentity, resetMatchUi: vi.fn() },
        ),
      );
      return null;
    }
    renderToStaticMarkup(createElement(Harness));
    const api = capture.mock.calls[0][0];
    api.requestEndMatch('draft', onEnded);
    expect(confirm).not.toHaveBeenCalled();
    api.endActiveMatch!(onEnded);
    expect(persistActive).not.toHaveBeenCalled();
    const dialog = confirm.mock.calls[0][0];
    expect(dialog.message).toContain(ongoing.opponentName);
    dialog.onConfirm();
    expect(notify).toHaveBeenCalledOnce();
    expect(onEnded).not.toHaveBeenCalled();
    api.requestEndMatch(null, onEnded);
    confirm.mock.calls[1][0].onConfirm();
    expect(persistActive).toHaveBeenCalledWith({ ...ongoing, endedEarly: true, resume: undefined });
    expect(onEnded).toHaveBeenCalledOnce();
  });

  it('IDS-186 ends only the chosen archive without replacing the active match or adding a set', () => {
    const values = syntheticStorage(prepared('active'), [
      archived(ongoing),
      archived(finished),
      archived(prepared('draft')),
    ]);
    const original = values.get(MATCH);
    const local = openLocalData();
    expect(local.endArchivedMatch('draft')).toBe(false);
    expect(local.endArchivedMatch('finished')).toBe(false);
    expect(local.endArchivedMatch('running')).toBe(true);
    expect(local.endArchivedMatch('running')).toBe(false);
    expect(values.get(MATCH)).toBe(original);
    const reloaded = openLocalData();
    expect(reloaded.matches.find((m) => m.id === 'running')?.state).toMatchObject({ ...ongoing, endedEarly: true });
    expect(reloaded.resumeArchivedMatch('running').ok).toBe(false);
  });

  it('IDS-186 leaves the archive unchanged when a write fails', () => {
    const values = syntheticStorage(prepared('active'), [archived(ongoing)], true);
    const original = values.get(LEGACY);
    const local = openLocalData();
    expect(local.endArchivedMatch('running')).toBe(false);
    expect(values.get(LEGACY)).toBe(original);
    expect(local.matches[0].state.endedEarly).toBeUndefined();
  });

  it('pins the active prepared match once and shows scores only where available', () => {
    const active = prepared('active');
    const first = prepared('archived');
    const html = renderHome(active, [
      archived(active),
      archived(first),
      archived(ongoing),
      archived(finished),
      archived(prepared('older')),
    ]);
    const [current, saved, live, completed] = rows(html);
    expect(rows(html)).toHaveLength(4);
    expect(current).toContain('data-current');
    expect(current).toContain('Current match');
    expect(current).toContain('Opponent active');
    expect(current).toContain('Prepared match');
    expect(current).not.toContain('0–0');
    expect(current).toMatch(/data-recent-resume[^>]*aria-label="Resume match[^"]*Opponent active/);
    expect(saved).toContain('Opponent archived');
    expect(saved).toContain('data-recent-resume');
    expect(live).toContain('Set 1 · 1:0');
    expect(completed).toContain('3–1');
    expect(completed).not.toContain('data-recent-resume');
    expect(html).toContain('data-resume-btn');
    expect(html).toContain('Match history');
  });

  it.each([
    { label: 'own', event: attack('kill', 'kill', 'own'), score: '1:0' },
    { label: 'opponent', event: attack('error', 'err', 'opponent'), score: '0:1' },
  ])('RV-N01 stat-only $label points in active and archived matches', ({ event, score }) => {
    setLang('en');
    const active = { ...ongoing, matchId: 'stat-current', events: [event] };
    const saved = { ...active, matchId: 'stat-archived' };
    const [current, archive] = rows(renderHome(active, [archived(saved)]));
    expect(current).toContain(`Set 1 · ${score}`);
    expect(archive).toContain(`Set 1 · ${score}`);
  });

  it('RV-N01 mixed points count only the current set in German', () => {
    setLang('de');
    const active: GameState = {
      ...ongoing,
      sets: { own: 1, opponent: 0 },
      setHistory: [{ own: 25, opponent: 0 }],
      events: [
        ...Array.from({ length: 25 }, (_, i) => attack(`previous-${i}`, 'kill', 'own')),
        attack('kill-second', 'kill', 'own', 2),
        point('point-second', 'own', 2),
        attack('error-second', 'err', 'opponent', 2),
      ],
    };
    expect(rows(renderHome(active, []))[0]).toContain('Satz 2 · 2:1');
  });

  it('RV-N01 stat-only points preserve the existing set-break display', () => {
    setLang('en');
    const active: GameState = {
      ...ongoing,
      sets: { own: 1, opponent: 0 },
      setHistory: [{ own: 25, opponent: 0 }],
      events: Array.from({ length: 25 }, (_, i) => attack(`first-${i}`, 'kill', 'own')),
    };
    const saved = { ...active, matchId: 'break-archive' };
    const [current, archive] = rows(renderHome(active, [archived(saved)]));
    expect(current).toContain('Set 2 · 0:0');
    expect(archive).toContain('Set 2 · 0:0');
  });

  it('RV-N01 does not invent a live score for non-scoring, prepared or completed matches', () => {
    setLang('en');
    const active = prepared('empty-prepared');
    const nonScoring = {
      ...ongoing,
      matchId: 'non-scoring',
      events: [attack('play', 'play')],
    };
    const completed = {
      ...finished,
      events: [attack('last-kill', 'kill', 'own')],
    };
    const [current, nonPoint, done] = rows(renderHome(active, [archived(nonScoring), archived(completed)]));
    expect(current).not.toContain('Set score');
    expect(current).not.toMatch(/Set \d+ ·/);
    expect(nonPoint).not.toMatch(/Set \d+ ·/);
    expect(done).not.toMatch(/Set \d+ ·/);
    expect(done).toContain('3–1');
  });

  it.each([ongoing, finished])('keeps the existing current match above the archive (case %#)', (active) => {
    const html = renderHome(active, [archived(prepared('other'))]);
    const [row] = rows(html);
    expect(row).toContain('Current match');
    expect(row).toContain(active.opponentName);
    expect(row).toContain(active === ongoing ? 'Match in progress' : 'Completed match');
  });

  it('exposes independent named and disabled controls while retaining read-only access in German', () => {
    setLang('de');
    const html = renderHome(prepared('active'), [archived(ongoing)], true);
    const [, row] = rows(html);
    expect(row.match(/<button\b/g)).toHaveLength(5);
    expect(row).toMatch(/disabled=""[^>]*data-end-match/);
    expect(row).toContain('data-match-options');
    expect(row).toContain('aria-expanded="false"');
    expect(row).toContain('aria-controls=');
    expect(row).not.toMatch(/<button\b(?:(?!<\/button>)[\s\S])*<button\b/);
    expect(row).toMatch(/<button[^>]*data-recent-open[^>]*>/);
    expect(row).toMatch(
      /<button[^>]*disabled=""[^>]*data-recent-resume[^>]*aria-label="Spiel fortsetzen · Synthetic team · Opponent running/,
    );
    expect(row).toMatch(
      /<button[^>]*disabled=""[^>]*data-recent-delete[^>]*aria-label="Spiel löschen · Synthetic team · Opponent running/,
    );
  });

  it.each([false, true])(
    'offers direct Resume in a saved set break after reload and archive adoption (scouting: %s)',
    (scout) => {
      const active: GameState = {
        ...ongoing,
        matchId: 'between',
        oppScout: scout,
        sets: { own: 1, opponent: 0 },
        events: Array.from({ length: 25 }, (_, index) => point('first-set-' + index, 'own')),
        setHistory: [{ own: 25, opponent: 0 }],
      };
      const away = prepared('another');
      syntheticStorage(active, [archived(away)]);
      const before = openLocalData();
      const [current] = rows(renderHome(before.active!, before.matches));
      expect(current).toMatch(/data-current[^]*?data-recent-resume[^>]*aria-label="Resume match/);
      expect(current).toContain('Set score · 1–0');
      expect(before.active?.lineups[2]).toBeUndefined();

      expect(before.resumeArchivedMatch(away.matchId!)).toEqual({ ok: true, cleanupPending: false });
      const reload = openLocalData();
      const paused = rows(renderHome(reload.active!, reload.matches)).find((row) => row.includes('Opponent running'));
      expect(paused).toContain('data-recent-resume');
      expect(reload.resumeArchivedMatch(active.matchId!)).toEqual({ ok: true, cleanupPending: false });
      const resumed = openLocalData();
      expect(resumed.active).toEqual(active);
      expect(resumed.active?.lineups[2]).toBeUndefined();
      expect(initialPreparationStep(resumed.active!)).toBe('own');
      expect(rows(renderHome(resumed.active!, resumed.matches))[0]).toContain('data-recent-resume');
    },
  );

  it('keeps an empty home and completed matches free of Resume actions', () => {
    const empty = { ...prepared('empty'), matchId: undefined, opponentName: '' };
    expect(renderHome(empty, [])).not.toMatch(/data-resume-btn|data-recent-resume/);
    expect(renderHome(finished, [])).not.toMatch(/data-resume-btn|data-recent-resume/);
  });

  it('surfaces conflicting IDs in the app and blocks mutations without changing bytes', () => {
    const active = prepared('same');
    const bytes = syntheticStorage(active, [archived(active)]);
    const before = new Map(bytes);
    const local = openLocalData();
    const html = renderToStaticMarkup(createElement(App, { local, testTeamInitialization: 'ready' }));
    expect(html).toContain('Reload before changing matches.');
    expect(html).toMatch(/disabled=""[^>]*data-resume-btn/);
    expect(html).toMatch(/disabled=""[^>]*data-recent-resume/);
    expect(html).toMatch(/disabled=""[^>]*data-recent-delete/);
    expect(rows(html)).toHaveLength(1);
    expect(bytes).toEqual(before);
  });

  it('shows the remaining cleanup after successful adoption and resumes the correct preparation step', () => {
    const own = makeGame().lineups[1];
    const target = { ...prepared('scouted'), oppScout: true, lineups: { 1: { ...own, firstServe: null } } };
    syntheticStorage(prepared('original'), [archived(target)], true);
    const local = openLocalData();
    expect(local.resumeArchivedMatch('scouted')).toEqual({ ok: true, cleanupPending: true });
    expect(initialPreparationStep(local.active!)).toBe('opponent');
    expect(local.matches.map((match) => match.id)).toEqual(['original']);
    const html = renderToStaticMarkup(createElement(App, { local, testTeamInitialization: 'ready' }));
    expect(html).toContain('The match was recovered. Cleanup of the old copy is still pending.');
    expect(html).toContain('Retry cleanup');
    expect(rows(html).filter((row) => row.includes('Opponent scouted'))).toHaveLength(1);
  });
});
