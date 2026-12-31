import type {
  AnalysisLocation,
  LiveEditorDraft,
  LiveResumeLocation,
  MatchResume,
  ResumeLocation,
  SetupDraft,
} from '../../contracts/resume';
import type { GameState } from '../../contracts/match';

export type RestoredLiveSnapshot = {
  matchId: string | null;
  set: number;
  location: LiveResumeLocation;
};

export function bindRestoredLive(
  state: GameState,
  location: LiveResumeLocation | undefined,
): RestoredLiveSnapshot | undefined {
  return location
    ? {
        matchId: state.matchId ?? null,
        set: (state.setHistory?.length ?? 0) + 1,
        location,
      }
    : undefined;
}

export function readRestoredLive(
  state: GameState,
  snapshot: RestoredLiveSnapshot | undefined,
): LiveResumeLocation | undefined {
  return snapshot?.matchId === (state.matchId ?? null) && snapshot.set === (state.setHistory?.length ?? 0) + 1
    ? snapshot.location
    : undefined;
}

export function consumeRestoredEditor(
  state: GameState,
  snapshot: RestoredLiveSnapshot | undefined,
  ...kinds: LiveEditorDraft['kind'][]
): RestoredLiveSnapshot | undefined {
  const location = readRestoredLive(state, snapshot);
  if (!snapshot || !location) return undefined;
  if (!location.editor || !kinds.includes(location.editor.kind)) return snapshot;
  return { ...snapshot, location: { ...location, editor: undefined } };
}

const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown): v is string => typeof v === 'string';
const list = (v: unknown, check: (entry: unknown) => boolean): boolean => Array.isArray(v) && v.every(check);
const optional = (v: unknown, check: (entry: unknown) => boolean): boolean => v === undefined || check(v);
const nullableText = (v: unknown): boolean => v === null || text(v);
const integer = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
const phase = (v: unknown) => v === null || v === 'rec' || v === 'def';
const player = (v: unknown) => object(v) && text(v.id) && text(v.number) && text(v.name) && text(v.role);
const slots = (v: unknown, check: (entry: unknown) => boolean) => Array.isArray(v) && v.length === 6 && v.every(check);
const own = (v: unknown) =>
  object(v) &&
  object(v.lineup) &&
  slots(v.lineup.positions, nullableText) &&
  nullableText(v.lineup.liberoId) &&
  optional(v.lineup.libero2Id, nullableText) &&
  list(v.lineup.liberoReplaces, text) &&
  (v.lineup.firstServe === null || v.lineup.firstServe === 'own' || v.lineup.firstServe === 'opponent') &&
  object(v.editor) &&
  integer(v.editor.libMode, 0, 2) &&
  nullableText(v.editor.pendingLibero) &&
  optional(v.editor.pendingPhase, phase) &&
  optional(v.editor.slot, (n) => n === null || integer(n, 1, 6)) &&
  typeof v.editor.customLiberoReplaces === 'boolean' &&
  list(v.editor.pendingLiberoReplaces, (entry) => object(entry) && text(entry.id) && integer(entry.slot, 0, 5));
const oppRole = (v: unknown) => v === 'S' || v === 'OH' || v === 'MB' || v === 'OPP';
const oppLibero = (v: unknown) =>
  object(v) &&
  (v.mode === 'none' || v.mode === 'one' || v.mode === 'two') &&
  text(v.rec) &&
  text(v.def) &&
  list(v.replaces, (slot) => integer(slot, 0, 5));
const oppLineup = (v: unknown): boolean =>
  object(v) && slots(v.nums, text) && slots(v.roles, oppRole) && oppLibero(v.libero);
const opponent = (v: unknown) =>
  object(v) &&
  object(v.lineup) &&
  oppLineup(v.lineup) &&
  (v.slot === null || integer(v.slot, 0, 5)) &&
  text(v.number) &&
  text(v.liberoNumber) &&
  nullableText(v.pending) &&
  phase(v.phase) &&
  typeof v.reapplyReplacements === 'boolean';
const oppRoster = (v: unknown) =>
  object(v) &&
  list(v.roster, player) &&
  (v.lineup === null || oppLineup(v.lineup)) &&
  optional(v.selected, (ids) => list(ids, text));
const liveRoster = (v: unknown) =>
  object(v) &&
  list(v.players, player) &&
  list(v.selected, text) &&
  text(v.opponent) &&
  text(v.date) &&
  integer(v.subLimit, 0, Number.MAX_SAFE_INTEGER);
const analysis = (v: unknown) =>
  object(v) &&
  v.page === 'analysis' &&
  (v.mode === 'quick' || v.mode === 'detail') &&
  (v.filter === null || integer(v.filter, 1, Number.MAX_SAFE_INTEGER)) &&
  typeof v.betweenSets === 'boolean' &&
  optional(v.selection, selection);
const rallyEditor = (v: unknown): boolean => {
  if (!object(v)) return false;
  switch (v.kind) {
    case 'quick':
      return text(v.playerId);
    case 'opponent-change':
      return (v.target === 'libero' || integer(v.target, 0, 5)) && optional(v.adding, player);
    case 'opponent-sub':
      return integer(v.slot, 0, 5) && text(v.number) && oppRole(v.role);
    case 'opponent-libero':
      return oppLibero(v.libero) && (v.field === 'rec' || v.field === 'def') && text(v.number);
    default:
      return false;
  }
};
const selection = (v: unknown) =>
  object(v) &&
  optional(v.editor, rallyEditor) &&
  object(v.own) &&
  text(v.own.key) &&
  nullableText(v.own.id) &&
  (v.opponent === null ||
    (object(v.opponent) &&
      text(v.opponent.key) &&
      text(v.opponent.num) &&
      typeof v.opponent.receiving === 'boolean' &&
      (v.opponent.slot === 'libero' || integer(v.opponent.slot, 0, 5))));

function setupMatchFields(v: Record<string, unknown>) {
  return (
    text(v.id) &&
    !!v.id.trim() &&
    integer(v.step, 1, v.scouting === true ? 5 : 3) &&
    text(v.pick) &&
    typeof v.scouting === 'boolean' &&
    text(v.date) &&
    nullableText(v.manualOpponent) &&
    text(v.opponentChoice) &&
    text(v.newOpponentName) &&
    text(v.acceptedNewName)
  );
}

function setupRosterFields(v: Record<string, unknown>) {
  return (
    list(v.teamRoster, player) &&
    list(v.pool, player) &&
    list(v.selected, text) &&
    nullableText(v.nameDraft) &&
    oppRoster(v.opponent) &&
    typeof v.opponentDirty === 'boolean'
  );
}

const preparationSide = (side: unknown) => side === 'overview' || side === 'own' || side === 'opponent';

function setupEditorFields(v: Record<string, unknown>) {
  return (
    optional(v.pendingOpponentLibero, player) &&
    optional(v.own, own) &&
    (v.step !== 5 || own(v.own)) &&
    optional(v.opponentEditor, opponent) &&
    optional(v.preparationSide, preparationSide)
  );
}

// Draft input may be incomplete or contain duplicate/blank numbers. Validate shape, not match eligibility.
export function isSetupDraft(v: unknown): v is SetupDraft {
  return object(v) && setupMatchFields(v) && setupRosterFields(v) && setupEditorFields(v);
}

function validLiveEditor(editor: unknown): boolean {
  if (editor === undefined) return true;
  if (!object(editor)) return false;
  switch (editor.kind) {
    case 'roster':
      return liveRoster(editor.draft);
    case 'own':
      return own(editor.draft);
    case 'opponent':
      return opponent(editor.draft);
    case 'opponent-setup':
      return (
        oppRoster(editor.roster) &&
        optional(editor.lineup, opponent) &&
        (editor.step === undefined || editor.step === 'roster' || (editor.step === 'lineup' && opponent(editor.lineup)))
      );
    default:
      return false;
  }
}

export function isResumeLocation(v: unknown): v is ResumeLocation {
  if (!object(v)) return false;
  switch (v.page) {
    case 'setup':
      return isSetupDraft(v.draft);
    case 'starting':
      return (
        object(v.draft) &&
        preparationSide(v.draft.side) &&
        optional(v.draft.own, own) &&
        optional(v.draft.opponent, opponent)
      );
    case 'analysis':
      return analysis(v);
    case 'live':
      return optional(v.selection, selection) && optional(v.analysis, analysis) && validLiveEditor(v.editor);
    default:
      return false;
  }
}

function ownedResume(state: GameState): MatchResume | undefined {
  const saved = state.resume;
  return saved?.version === 1 &&
    saved.matchId === (state.matchId ?? null) &&
    saved.set === (state.setHistory?.length ?? 0) + 1
    ? saved
    : undefined;
}

export function analysisResumeLocation(state: GameState): AnalysisLocation | undefined {
  const review = ownedResume(state)?.review;
  if (analysis(review)) return review;
  const saved = resumeLocation(state);
  if (saved?.page === 'analysis') return saved;
  // A paused editor can also carry its previous analysis context.
  return saved?.page === 'live' ? saved.analysis : undefined;
}

export function resumeLocation(state: GameState): ResumeLocation | undefined {
  const saved = ownedResume(state);
  if (!saved || !isResumeLocation(saved.location)) return undefined;
  if (saved.location.page === 'setup' && saved.location.draft.id !== saved.matchId) return undefined;
  return saved.location;
}
