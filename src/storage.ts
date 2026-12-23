// Stage 5: teams and finished matches, saved on this device (localStorage)
import type { GameState, MatchResume, Player, ResumeLocation, SavedMatch, SetupDraft, Team } from './types';
import { hasLineupShape, hasMatchShape, hasPlayerArrayShape, isRecord } from './matchShape';
import { validPreparedMatch } from './preparedMatch';
import { validateRoster, validRosterIdentities } from './roster';
import { withTestTeams } from './testTeams';
import { isMatchOver } from './scoring';
import { analysisResumeLocation, isResumeLocation, isSetupDraft, resumeLocation } from './resumeContext';

const TEAMS_KEY = 'indoorstats_teams';
const MATCHES_KEY = 'indoorstats_matches';
const CURRENT_TEAM_KEY = 'indoorstats_team';
const MATCH_KEY = 'indoorstats_match';
const ROSTER_KEY = 'indoorstats_roster';

const read = <T>(key: string, fallback: T): T => {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
};
// Returns false when the browser storage is full
const write = (key: string, value: unknown): boolean => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
};

export const newId = (p: string) => `${p}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

export const loadTeams = (): Team[] => read<Team[]>(TEAMS_KEY, []);
export const saveTeams = (teams: Team[]) => write(TEAMS_KEY, teams);
export const loadCurrentTeamId = (): string | null => read<string | null>(CURRENT_TEAM_KEY, null);
export const saveCurrentTeamId = (id: string) => write(CURRENT_TEAM_KEY, id);

export const loadMatches = (): SavedMatch[] => read<SavedMatch[]>(MATCHES_KEY, []);
export const saveMatches = (m: SavedMatch[]) => write(MATCHES_KEY, m);

// A match is worth keeping once something was recorded
export const hasData = (s: GameState) => s.events.some((e) => e.kind === 'stat' || e.kind === 'point');

type Stored<T> = { value: T | null; raw: string | null; invalid: boolean };
// A deleted active match still needs a container for the remaining archives.
// A pure legacy installation may also rely on the active record as its team pool.
// IDS-146 A1.2: retain the exact source record until the separate legacy copy is removed.
// This proves ownership even if cleanup failed or another tab changed the legacy record.
type LifecycleMeta = {
  empty: boolean;
  fallback?: { players: Player[]; teamId?: string };
  legacyAdoptions?: SavedMatch[];
};
type MatchRecord = GameState & {
  archivedMatches?: SavedMatch[];
  lifecycle?: LifecycleMeta;
  creationDraft?: SetupDraft;
};
type ResumeMatchResult = { ok: false } | { ok: true; cleanupPending: boolean };

// Match existence is not the same as a played rally or a confirmed lineup.
export function hasStoredMatch(state: GameState | null): boolean {
  return (
    !!state &&
    (!!state.matchId ||
      !!state.opponentName?.trim() ||
      !!state.events?.length ||
      !!state.setHistory?.length ||
      !!state.sets?.own ||
      !!state.sets?.opponent ||
      !!state.pending ||
      !!state.lastRally ||
      Object.keys(state.lineups ?? {}).length > 0 ||
      Object.keys(state.oppLineups ?? {}).length > 0)
  );
}

export function storedMatchStatus(state: GameState): 'prepared' | 'in-progress' | 'completed' {
  if (state.sets && isMatchOver(state.sets)) return 'completed';
  return state.events?.length ||
    state.setHistory?.length ||
    state.sets?.own ||
    state.sets?.opponent ||
    state.pending?.actions?.length ||
    state.lastRally
    ? 'in-progress'
    : 'prepared';
}

function emptyMatchRecord(): GameState {
  return {
    players: [],
    events: [],
    setHistory: [],
    sets: { own: 0, opponent: 0 },
    matchDate: '',
    opponentName: '',
    autoScore: true,
    subLimit: 8,
    pending: null,
    lineups: {},
    templateLineup: null,
  };
}
export type TestTeamInitialization = 'ready' | 'legacy' | 'failed';

function readChecked<T>(key: string, validates: (value: unknown) => value is T): Stored<T> {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return { value: null, raw, invalid: false };
    const value: unknown = JSON.parse(raw);
    return validates(value) ? { value, raw, invalid: false } : { value: null, raw, invalid: true };
  } catch {
    return { value: null, raw: null, invalid: true };
  }
}

function commit<T>(key: string, previous: Stored<T>, value: T): boolean {
  try {
    if (previous.invalid || localStorage.getItem(key) !== previous.raw) return false;
    const raw = JSON.stringify(value);
    localStorage.setItem(key, raw);
    Object.assign(previous, { value, raw });
    return true;
  } catch {
    return false;
  }
}

function archives(value: unknown): value is SavedMatch[] {
  return Array.isArray(value) && value.every((m) => isRecord(m) && typeof m.id === 'string' && hasMatchShape(m.state));
}

function validLifecycle(value: unknown): value is LifecycleMeta {
  return (
    isRecord(value) &&
    typeof value.empty === 'boolean' &&
    (value.legacyAdoptions === undefined || archives(value.legacyAdoptions)) &&
    (value.fallback === undefined ||
      (isRecord(value.fallback) &&
        hasPlayerArrayShape(value.fallback.players) &&
        (value.fallback.teamId === undefined || typeof value.fallback.teamId === 'string')))
  );
}

function matchRecord(value: unknown): value is MatchRecord {
  return (
    hasMatchShape(value) &&
    (!('archivedMatches' in value) || archives(value.archivedMatches)) &&
    (!('lifecycle' in value) || (validLifecycle(value.lifecycle) && (!value.lifecycle.empty || !hasStoredMatch(value))))
  );
}

export function openLocalData() {
  const teams = readChecked(
    TEAMS_KEY,
    (v): v is Team[] =>
      Array.isArray(v) &&
      v.every(
        (t) =>
          isRecord(t) &&
          typeof t.id === 'string' &&
          typeof t.name === 'string' &&
          hasPlayerArrayShape(t.players) &&
          (t.lastLineup == null || hasLineupShape(t.lastLineup)),
      ),
  );
  const active = readChecked(MATCH_KEY, matchRecord);
  const legacyArchives = readChecked(MATCHES_KEY, archives);
  const roster = teams.value?.length ? null : readChecked(ROSTER_KEY, hasPlayerArrayShape);
  const legacyTeam = readChecked(CURRENT_TEAM_KEY, (v): v is string | null => v === null || typeof v === 'string');
  const invalid = teams.invalid || active.invalid || legacyArchives.invalid || !!roster?.invalid;
  const currentState = (): GameState | null => {
    if (!active.value || active.value.lifecycle?.empty) return null;
    const { archivedMatches, lifecycle, creationDraft, ...state } = active.value;
    return state;
  };
  const modernArchives = () => active.value?.archivedMatches ?? [];
  const adoptions = () => active.value?.lifecycle?.legacyAdoptions ?? [];
  const legacyRecords = () => legacyArchives.value ?? [];
  const owners = (id: string) =>
    Number(currentState()?.matchId === id) + modernArchives().filter((item) => item.id === id).length;
  const adoptedCopy = (item: SavedMatch) =>
    owners(item.id) === 1 &&
    legacyRecords().filter((source) => source.id === item.id).length === 1 &&
    adoptions().filter((source) => source.id === item.id).length === 1 &&
    adoptions().some((source) => source.id === item.id && JSON.stringify(source) === JSON.stringify(item));
  // Only an exact, proven copy is hidden. Changed or ambiguous legacy records remain visible as conflicts.
  const allArchives = () => [...modernArchives(), ...legacyRecords().filter((item) => !adoptedCopy(item))];
  const pendingCleanup = () =>
    adoptions()
      .filter((source) => legacyRecords().some((item) => item.id === source.id))
      .map((source) => source.id);
  const sourceIsCurrent = () => {
    try {
      return (
        localStorage.getItem(TEAMS_KEY) === teams.raw &&
        localStorage.getItem(MATCH_KEY) === active.raw &&
        localStorage.getItem(MATCHES_KEY) === legacyArchives.raw &&
        localStorage.getItem(CURRENT_TEAM_KEY) === legacyTeam.raw &&
        (!roster || localStorage.getItem(ROSTER_KEY) === roster.raw)
      );
    } catch {
      return false;
    }
  };
  // New lifecycle operations fail closed on ambiguous identities or stale sources.
  const consistentIds = () => {
    const saved = allArchives();
    const ids = saved.map((item) => item.id);
    const currentId = currentState()?.matchId;
    const rawLegacy = legacyRecords();
    const sources = adoptions();
    const validId = (item: SavedMatch) => !!item.id.trim() && (!item.state.matchId || item.state.matchId === item.id);
    return (
      saved.every(validId) &&
      rawLegacy.every(validId) &&
      sources.every(validId) &&
      new Set(rawLegacy.map((item) => item.id)).size === rawLegacy.length &&
      new Set(sources.map((item) => item.id)).size === sources.length &&
      sources.every(
        (source) =>
          owners(source.id) === 1 &&
          rawLegacy.every((item) => item.id !== source.id || JSON.stringify(item) === JSON.stringify(source)),
      ) &&
      new Set(ids).size === ids.length &&
      (!currentId || !ids.includes(currentId))
    );
  };
  const lifecycleReady = () => !invalid && !legacyTeam.invalid && sourceIsCurrent() && consistentIds();
  const retainedAdoptions = (sources = adoptions()) =>
    sources.filter((source) => legacyRecords().some((item) => item.id === source.id));
  const lifecycleMeta = (empty: boolean, sources = retainedAdoptions()): LifecycleMeta => {
    const previous = active.value?.lifecycle?.fallback;
    const current = currentState();
    const fallback =
      previous ??
      (!teams.value?.length && !roster?.value && current
        ? { players: current.players, teamId: current.teamId ?? legacyTeam.value ?? undefined }
        : undefined);
    return { empty, ...(fallback ? { fallback } : {}), ...(sources.length ? { legacyAdoptions: sources } : {}) };
  };
  const commitLifecycle = (
    state: GameState | null,
    archived: SavedMatch[],
    sources = retainedAdoptions(),
    consumeCreation = false,
  ) =>
    commit(
      MATCH_KEY,
      active,
      structuredClone({
        ...(state ?? emptyMatchRecord()),
        archivedMatches: archived,
        lifecycle: lifecycleMeta(state === null, sources),
        creationDraft: consumeCreation ? undefined : active.value?.creationDraft,
      }),
    );

  const envelope = (state: GameState, location: ResumeLocation, id = state.matchId ?? null): MatchResume => ({
    version: 1,
    matchId: id,
    set: (state.setHistory?.length ?? 0) + 1,
    location,
  });

  // IDS-146 A3.3: reviewing a stored match can update its analysis view without replacing its editor draft.
  const reviewEnvelope = (
    state: GameState,
    review: Extract<ResumeLocation, { page: 'analysis' }>,
    id: string | null,
  ) => {
    const saved = resumeLocation({ ...state, matchId: id ?? undefined });
    return { ...envelope(state, saved?.page !== 'analysis' && saved ? saved : review, id), review };
  };

  function canPause(state: GameState, location: ResumeLocation, id: string | null): boolean {
    return (
      isResumeLocation(location) &&
      (storedMatchStatus(state) !== 'completed' || location.page === 'analysis') &&
      (location.page !== 'setup' || location.draft.id === id)
    );
  }

  const archiveCurrent = (excludedId?: string): SavedMatch[] | null => {
    const current = currentState();
    const previous = modernArchives().filter((item) => item.id !== excludedId);
    if (!current || !hasStoredMatch(current)) return previous;
    const id = current.matchId ?? newId('m');
    if (id === excludedId || allArchives().some((item) => item.id === id)) return null;
    const archived: SavedMatch = {
      id,
      teamId: current.teamId ?? legacyTeam.value ?? null,
      teamName: current.teamName ?? 'Team',
      savedAt: Date.now(),
      state: {
        ...current,
        matchId: id,
        ...(current.resume?.matchId === null ? { resume: { ...current.resume, matchId: id } } : {}),
      },
    };
    return [archived, ...previous];
  };

  // Remove only the unchanged source of a committed adoption. A failure leaves its canonical owner intact.
  const cleanupLegacy = (id: string): boolean => {
    if (!lifecycleReady() || !adoptions().some((source) => source.id === id)) return false;
    const source = legacyRecords().find((item) => item.id === id);
    if (!source) return true;
    if (!adoptedCopy(source)) return false;
    return commit(
      MATCHES_KEY,
      legacyArchives,
      legacyRecords().filter((item) => item.id !== id),
    );
  };
  const cleanupBeforeDelete = (id: string) => !adoptions().some((source) => source.id === id) || cleanupLegacy(id);
  const deleteSavedMatch = (id: string): boolean => {
    if (!lifecycleReady()) return false;
    if (modernArchives().some((item) => item.id === id)) {
      if (!cleanupBeforeDelete(id) || !lifecycleReady()) return false;
      // Do not change the current match or mark an untagged current match as managed.
      const meta = active.value?.lifecycle;
      return commit(
        MATCH_KEY,
        active,
        structuredClone({
          ...active.value!,
          archivedMatches: modernArchives().filter((item) => item.id !== id),
          ...(meta ? { lifecycle: { ...meta, legacyAdoptions: retainedAdoptions() } } : {}),
        }),
      );
    }
    // Never delete the legacy shadow of an active canonical match via an archive-only operation.
    if (!allArchives().some((item) => item.id === id)) return false;
    return commit(
      MATCHES_KEY,
      legacyArchives,
      legacyRecords().filter((item) => item.id !== id),
    );
  };

  return {
    get creationDraft() {
      const draft = active.value?.creationDraft;
      return isSetupDraft(draft) ? structuredClone(draft) : null;
    },
    saveCreationDraft: (draft: SetupDraft) => {
      if (
        !lifecycleReady() ||
        !isSetupDraft(draft) ||
        currentState()?.matchId === draft.id ||
        allArchives().some((match) => match.id === draft.id) ||
        (active.value?.creationDraft && active.value.creationDraft.id !== draft.id)
      )
        return false;
      const base = active.value ?? { ...emptyMatchRecord(), lifecycle: lifecycleMeta(true) };
      return commit(MATCH_KEY, active, structuredClone({ ...base, creationDraft: draft }));
    },
    deleteCreationDraft: (id: string) => {
      if (!lifecycleReady() || active.value?.creationDraft?.id !== id) return false;
      const { creationDraft, ...record } = active.value;
      return commit(MATCH_KEY, active, record);
    },
    pauseActive: (next: GameState, location: ResumeLocation, fromSavedAnalysis = false) => {
      const stored = currentState();
      if (
        !lifecycleReady() ||
        !stored ||
        !hasStoredMatch(stored) ||
        !hasMatchShape(next) ||
        (stored.matchId ?? null) !== (next.matchId ?? null) ||
        !canPause(next, location, next.matchId ?? null)
      )
        return false;
      // IDS-146 B06: resuming Live must not discard a saved analysis
      // preference when the same match is paused again.
      // Resolve against the new match/set, never against stale metadata
      // retained only by an earlier in-memory GameState.
      const priorReview =
        location.page !== 'analysis' && !(location.page === 'live' && location.analysis)
          ? analysisResumeLocation({ ...next, resume: stored.resume })
          : undefined;

      const resume =
        fromSavedAnalysis && location.page === 'analysis'
          ? reviewEnvelope({ ...next, resume: stored.resume }, location, next.matchId ?? null)
          : {
              ...envelope(next, location),
              ...(priorReview
                ? {
                    review: {
                      ...priorReview,
                      selection: location.page === 'live' ? location.selection : undefined,
                    },
                  }
                : {}),
            };
      return commit(
        MATCH_KEY,
        active,
        structuredClone({
          ...next,
          resume,
          archivedMatches: modernArchives(),
          lifecycle: active.value?.lifecycle,
          creationDraft: active.value?.creationDraft,
        }),
      );
    },
    pauseSavedAnalysis: (id: string, location: Extract<ResumeLocation, { page: 'analysis' }>) => {
      if (!lifecycleReady() || location.page !== 'analysis' || !isResumeLocation(location)) return false;
      const target = allArchives().find((item) => item.id === id);
      if (!target) return false;
      const updated = { ...target, state: { ...target.state, resume: reviewEnvelope(target.state, location, id) } };
      if (modernArchives().some((item) => item.id === id))
        return commit(
          MATCH_KEY,
          active,
          structuredClone({
            ...active.value!,
            archivedMatches: modernArchives().map((item) => (item.id === id ? updated : item)),
          }),
        );
      return commit(
        MATCHES_KEY,
        legacyArchives,
        structuredClone(legacyRecords().map((item) => (item.id === id ? updated : item))),
      );
    },
    get teams() {
      return teams.value;
    },
    get active() {
      return structuredClone(currentState());
    },
    get roster() {
      return structuredClone(roster?.value ?? active.value?.lifecycle?.fallback?.players ?? null);
    },
    get legacyTeamId() {
      return legacyTeam.value ?? active.value?.lifecycle?.fallback?.teamId ?? null;
    },
    get matches() {
      return structuredClone(allArchives());
    },
    get legacyCleanupPending() {
      return pendingCleanup();
    },
    get lifecycleConflict() {
      return !consistentIds();
    },
    isLifecycleCurrent: lifecycleReady,
    retryLegacyCleanup: cleanupLegacy,
    invalid,

    // IDS-146 A1.1: create/activate only after all match rosters are confirmed.
    createPreparedMatch: (next: GameState): boolean => {
      if (
        !lifecycleReady() ||
        !validPreparedMatch(next) ||
        currentState()?.matchId === next.matchId ||
        allArchives().some((item) => item.id === next.matchId)
      )
        return false;
      const archived = archiveCurrent();
      if (!archived || archived.some((item) => item.id === next.matchId)) return false;
      return commitLifecycle(next, archived, retainedAdoptions(), active.value?.creationDraft?.id === next.matchId);
    },
    resumeArchivedMatch: (id: string): ResumeMatchResult => {
      if (!lifecycleReady()) return { ok: false };
      const target = allArchives().find((item) => item.id === id);
      if (!target || storedMatchStatus(target.state) === 'completed') return { ok: false };
      const archived = archiveCurrent(id);
      if (!archived) return { ok: false };
      const next = {
        ...target.state,
        matchId: id,
        teamId: target.state.teamId ?? target.teamId ?? undefined,
        teamName: target.state.teamName ?? target.teamName,
      };
      const fromLegacy = !modernArchives().some((item) => item.id === id);
      const sources = [...retainedAdoptions(), ...(fromLegacy ? [target] : [])];
      // First commit ownership and the complete active/archived state. Only then attempt legacy cleanup.
      if (!commitLifecycle(next, archived, sources)) return { ok: false };
      const cleanupPending = pendingCleanup().includes(id) && !cleanupLegacy(id);
      return { ok: true, cleanupPending };
    },
    deleteActiveMatch: (expectedId: string | null): boolean => {
      const current = currentState();
      if (!lifecycleReady() || !current || !hasStoredMatch(current) || (current.matchId ?? null) !== expectedId)
        return false;
      if (current.matchId && (!cleanupBeforeDelete(current.matchId) || !lifecycleReady())) return false;
      return commitLifecycle(null, modernArchives());
    },
    deleteSavedMatch,
    // IDS-134 R5: provision from the checked snapshot outside React render. Keep legacy fallback until its normal save.
    initializeTestTeams: (): TestTeamInitialization => {
      if (invalid || legacyTeam.invalid || !sourceIsCurrent()) return 'failed';
      const existing = teams.value ?? [];
      if (!existing.length && (active.value || roster?.value?.length || legacyTeam.value !== null)) return 'legacy';
      const next = withTestTeams(existing, !legacyArchives.value?.length);
      if (!next) return 'failed';
      return next === existing || commit(TEAMS_KEY, teams, next) ? 'ready' : 'failed';
    },
    // IDS-125 RV-B02: a no-op may clear a failed draft only if the confirmed bytes still exist.
    isActiveCurrent: () => {
      try {
        return !active.invalid && active.raw !== null && localStorage.getItem(MATCH_KEY) === active.raw;
      } catch {
        return false;
      }
    },
    saveTeams: (next: Team[]) => !roster?.invalid && commit(TEAMS_KEY, teams, next),
    // IDS-134 P1 AK2: append the complete team without rewriting the active match or existing teams.
    addSetupTeam: (team: Team, fallback: Team[]) => {
      // IDS-134 RV-B02: do not promote a stale or unreadable legacy snapshot into TEAMS.
      if (!teams.value?.length && (invalid || legacyTeam.invalid || !sourceIsCurrent())) return false;
      const existing = teams.value?.length ? teams.value : fallback;
      if (
        roster?.invalid ||
        !team.name.trim() ||
        existing.some((record) => record.id === team.id) ||
        !validateRoster(team.players).valid ||
        !validRosterIdentities(team.players)
      )
        return false;
      return commit(TEAMS_KEY, teams, [...existing, { ...team, name: team.name.trim() }]);
    },
    // IDS-133: rename one team using the stored records, including unmodified legacy fields.
    renameTeam: (team: Team, name: string) => {
      const trimmed = name.trim();
      if (!trimmed || roster?.invalid) return false;
      const existing = teams.value ?? [];
      if (!existing.length) return commit(TEAMS_KEY, teams, [{ ...team, name: trimmed }]);
      if (!existing.some((record) => record.id === team.id)) return false;
      return commit(
        TEAMS_KEY,
        teams,
        existing.map((record) => (record.id === team.id ? { ...record, name: trimmed } : record)),
      );
    },
    // IDS-82 AK82-03/06: commit the replacement and archive together. Legacy archive bytes stay in their original key.
    saveActive: (state: GameState, archive?: SavedMatch) => {
      // A newer confirmed action supersedes the last paused editor snapshot.
      const { resume, ...next } = state;
      const creationDraft = active.value?.creationDraft;
      // Managed matches may be updated, never silently replaced or resurrected by autosave.
      if (active.value?.lifecycle || active.value?.matchId || next.matchId) {
        const current = currentState();
        if (archive || !current?.matchId || next.matchId !== current.matchId || !hasMatchShape(next)) return false;
        const meta = active.value?.lifecycle ?? { empty: false };
        // Autosave retains ownership evidence; prune only after the legacy snapshot is verified current.
        const sources = sourceIsCurrent() ? retainedAdoptions() : adoptions();
        return commit(
          MATCH_KEY,
          active,
          structuredClone({
            ...next,
            archivedMatches: modernArchives(),
            lifecycle: { ...meta, legacyAdoptions: sources },
            creationDraft,
          }),
        );
      }
      if (archive && (legacyArchives.invalid || roster?.invalid)) return false;
      const previous = active.value?.archivedMatches ?? [];
      return commit(MATCH_KEY, active, {
        ...next,
        archivedMatches: archive ? [archive, ...previous] : previous,
        creationDraft,
      });
    },
    deleteArchive: (id: string) => {
      if (active.value?.lifecycle || active.value?.matchId) return deleteSavedMatch(id);
      if (active.value?.archivedMatches?.some((m) => m.id === id)) {
        return commit(MATCH_KEY, active, {
          ...active.value,
          archivedMatches: active.value.archivedMatches.filter((m) => m.id !== id),
        });
      }
      return (
        !active.invalid &&
        commit(
          MATCHES_KEY,
          legacyArchives,
          (legacyArchives.value ?? []).filter((m) => m.id !== id),
        )
      );
    },
  };
}
