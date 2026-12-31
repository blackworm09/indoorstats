import { useRef, useState } from 'react';
import { t } from '../../shared/i18n/i18n';
import {
  canEditPreparation,
  canEditSetPreparation,
  setOwnReady,
  initialPreparationStep,
} from '../../domain/match/setup';
import {
  analysisResumeLocation,
  bindRestoredLive,
  consumeRestoredEditor,
  readRestoredLive,
  resumeLocation,
  type RestoredLiveSnapshot,
} from './resumeContext';
import { currentSetNumber, matchFinished } from '../../domain/match/scoring';
import { storedMatchStatus } from '../../domain/match/matchStatus';
import { type openLocalData } from '../../infrastructure/persistence/storage';
import type { GameState } from '../../contracts/match';
import type {
  LiveEditorDraft,
  OpponentDraft,
  PreparedDraft,
  RallyEditor,
  RallySelection,
  ResumeLocation,
  SetupDraft,
} from '../../contracts/resume';
import type { useMatchController } from '../match/useMatchController';
import {
  readActiveMatch,
  storageMessage,
  type MatchConfirmation,
  type useMatchLifecycle,
} from '../match/useMatchLifecycle';

export type MatchView = 'home' | 'setup' | 'starting' | 'teams' | 'track' | 'report';
type Match = Pick<
  ReturnType<typeof useMatchController>,
  'gameState' | 'getLatestState' | 'getSavedState' | 'storageFailed' | 'savePause'
>;
type Lifecycle = Pick<
  ReturnType<typeof useMatchLifecycle>,
  'matches' | 'matchExists' | 'canChangeMatches' | 'syncStorageConflict' | 'refreshMatches'
>;

export function useMatchResume(
  local: ReturnType<typeof openLocalData>,
  match: Match,
  lifecycle: Lifecycle,
  {
    view,
    setView,
    notify,
    confirm,
    createOpponentDraft,
    invalidateSetCompletion,
  }: {
    view: MatchView;
    setView: (view: MatchView) => void;
    createOpponentDraft: () => OpponentDraft;
    invalidateSetCompletion: () => void;
    notify: (message: string) => void;
    confirm: (confirmation: MatchConfirmation) => void;
  },
) {
  const { gameState, getLatestState, getSavedState, storageFailed, savePause } = match;
  const { matches, matchExists, canChangeMatches, syncStorageConflict, refreshMatches } = lifecycle;
  const [showConfig, setShowConfig] = useState(false);
  const [restoredSetup, setRestoredSetup] = useState<SetupDraft>();
  const [restoredPreparation, setRestoredPreparation] = useState<PreparedDraft>();
  const [restoredLiveSnapshot, setRestoredLive] = useState<RestoredLiveSnapshot>();
  const restoredLive = readRestoredLive(gameState, restoredLiveSnapshot);
  const [rallyResumeVersion, setRallyResumeVersion] = useState(0);
  const rallySelection = useRef<RallySelection | undefined>(undefined);
  const reviewingFromHome = useRef(false);
  const [showLineup, setShowLineup] = useState(false);
  const [showOppLineup, setShowOppLineup] = useState(false);
  const [opponentDraft, setOpponentDraft] = useState(createOpponentDraft);
  const [reportMatchId, setReportMatchId] = useState<string | null>(null); // null = this match
  const [analysisMode, setAnalysisMode] = useState<'quick' | 'detail'>('detail');
  const [analysisSet, setAnalysisSet] = useState<number | null>(null);
  const [betweenSets, setBetweenSets] = useState(false);

  const preparationStep = initialPreparationStep(gameState);
  const setNum = currentSetNumber(gameState);
  const matchOver = matchFinished(gameState);

  const clearRestoredSetup = () => setRestoredSetup(undefined);
  const clearRestoredLive = () => setRestoredLive(undefined);
  const recordRallySelection = (selection: RallySelection) => {
    rallySelection.current = selection;
  };
  const consumeEditor = (...kinds: LiveEditorDraft['kind'][]) => {
    setRestoredLive((prev) => consumeRestoredEditor(gameState, prev, ...kinds));
  };

  function resetResume() {
    setRestoredPreparation(undefined);
    setRestoredLive(undefined);
    rallySelection.current = undefined;
    setAnalysisMode('detail');
    selectReportMatch(null);
    setBetweenSets(false);
    setShowConfig(false);
    setShowLineup(false);
    setShowOppLineup(false);
    setOpponentDraft(createOpponentDraft());
  }

  const selectReportMatch = (id: string | null) => {
    setReportMatchId(id);
    setAnalysisSet(null);
  };
  const openLiveAnalysis = (
    completedSet?: number,
    final = matchOver,
    mode: 'quick' | 'detail' = final ? 'detail' : 'quick',
  ) => {
    setReportMatchId(null);
    setAnalysisMode(mode);
    setAnalysisSet(final ? null : (completedSet ?? setNum));
    setBetweenSets(!final && completedSet !== undefined);
    setView('report');
  };
  const resumeTracking = () => {
    if (reviewingFromHome.current) {
      if (!canChangeMatches()) return;
      const current = local.active;
      if (!current) return;
      restoreMatchLocation(readActiveMatch(local, current), true);
      return;
    }
    reviewingFromHome.current = false;
    setBetweenSets(false);
    setView(preparationStep ? 'starting' : 'track');
  };
  function restoreMatchLocation(next: GameState, preferLive = false) {
    // IDS-146 RV-B02: hydrate a new RallyView only at an explicit resume boundary.
    setRallyResumeVersion((version) => version + 1);
    reviewingFromHome.current = false;
    const saved = resumeLocation(next);
    const preparation = initialPreparationStep(next);
    const finished = matchFinished(next);
    setReportMatchId(null);
    setBetweenSets(false);
    setRestoredSetup(undefined);
    setRestoredPreparation(undefined);
    setRestoredLive(undefined);
    setShowConfig(false);
    setShowLineup(false);
    setShowOppLineup(false);
    rallySelection.current = undefined;
    if (saved?.page === 'analysis') {
      setRestoredLive(
        bindRestoredLive(next, saved.selection ? { page: 'live', selection: saved.selection } : undefined),
      );
      if (preferLive && !finished) {
        setView(preparation ? 'starting' : 'track');
        return preparation ? 'starting' : 'track';
      }
      setAnalysisMode(saved.mode);
      setAnalysisSet(saved.filter);
      setBetweenSets(saved.betweenSets && !finished);
      setView('report');
      return 'report';
    }
    if (!finished && saved?.page === 'setup' && canEditPreparation(next)) {
      setRestoredSetup(saved.draft);
      setView('setup');
      return 'setup';
    }
    if (
      !finished &&
      canEditSetPreparation(next) &&
      saved?.page === 'live' &&
      (saved.editor?.kind === 'own' || saved.editor?.kind === 'opponent') &&
      preferLive
    ) {
      setRestoredPreparation(
        saved.editor.kind === 'own'
          ? { side: 'own', own: saved.editor.draft }
          : { side: 'opponent', opponent: saved.editor.draft },
      );
      setView('starting');
      return 'starting';
    }
    if (!finished && saved?.page === 'live' && (!preparation || saved.analysis)) {
      setRestoredLive(bindRestoredLive(next, saved));
      rallySelection.current = saved.selection;
      const editor = saved.editor;
      if (editor?.kind === 'roster') setShowConfig(true);
      if (editor?.kind === 'own') setShowLineup(true);
      if (editor?.kind === 'opponent' || editor?.kind === 'opponent-setup') setShowOppLineup(true);
      if (editor?.kind === 'opponent-setup') setOpponentDraft(editor.roster);
      if (saved.analysis && !preferLive) {
        setAnalysisMode(saved.analysis.mode);
        setAnalysisSet(saved.analysis.filter);
        setBetweenSets(saved.analysis.betweenSets);
        setView('report');
        return 'report';
      }
    }
    if (!finished && (preparation || (saved?.page === 'starting' && canEditSetPreparation(next)))) {
      if (saved?.page === 'starting') setRestoredPreparation(saved.draft);
      else if (saved?.page === 'live' && saved.editor?.kind === 'own') {
        setRestoredPreparation({ side: 'own', own: saved.editor.draft });
      } else if (saved?.page === 'live' && saved.editor?.kind === 'opponent') {
        setRestoredPreparation({ side: 'opponent', opponent: saved.editor.draft });
      }
      setView('starting');
      return 'starting';
    }
    // IDS-162: a reload during the set break returns to the confirmed lineup sheet, not into the unplayed set.
    if (!finished && !saved && setOwnReady(next) && canEditSetPreparation(next)) {
      setView('starting');
      return 'starting';
    }
    setView(finished ? 'report' : 'track');
    return finished ? 'report' : 'track';
  }
  const resumeCurrentMatch = () => {
    if (matchExists && !matchOver && canChangeMatches())
      restoreMatchLocation(readActiveMatch(local, local.active), true);
  };
  const showAnalysis = (mode: 'quick' | 'detail') => {
    if (view === 'report') setAnalysisMode(mode);
    else openLiveAnalysis(undefined, matchOver, mode);
  };
  // IDS-146: opening a draft does not replace the current match.
  const resumeCreation = () => {
    if (!canChangeMatches()) return;
    const draft = local.creationDraft;
    if (!draft) return;
    setRestoredSetup(draft);
    setView('setup');
  };
  const newMatch = () => {
    if (!canChangeMatches()) return;
    if (local.creationDraft) {
      resumeCreation();
      return;
    }
    setRestoredSetup(undefined);
    setShowConfig(false);
    setShowLineup(false);
    setShowOppLineup(false);
    setView('setup');
  };

  const openMatch = (id: string | null) => {
    const current = id === null;
    const target = current ? local.active : matches.find((match) => match.id === id)?.state;
    if (!target || storedMatchStatus(target) === 'prepared') {
      return;
    }
    const saved = analysisResumeLocation(current ? target : { ...target, matchId: id });
    reviewingFromHome.current = true;
    setRestoredLive(
      bindRestoredLive(
        gameState,
        current && saved?.selection ? { page: 'live', selection: saved.selection } : undefined,
      ),
    );
    selectReportMatch(id);
    setAnalysisMode(saved?.mode ?? 'detail');
    if (saved) setAnalysisSet(saved.filter);
    setBetweenSets(current && !!saved?.betweenSets && !matchOver);
    setView('report');
  };

  function pauseAndGoHome(write: () => boolean, committed?: () => void) {
    if (!write()) {
      syncStorageConflict();
      confirm({
        message: t(storageMessage),
        confirmLabel: t('Retry'),
        onConfirm: () => pauseAndGoHome(write, committed),
      });
      return;
    }
    committed?.();
    invalidateSetCompletion();
    setRestoredLive(undefined);
    setShowConfig(false);
    setShowLineup(false);
    setShowOppLineup(false);
    setView('home');
  }

  // IDS-146: consuming an editor requires the persisted snapshot and a current storage session.
  const canConsumeEditor = (snapshot: GameState) =>
    snapshot === getSavedState() && !storageFailed && local.isLifecycleCurrent();

  const pauseActive = (location: ResumeLocation, fromSavedAnalysis = false) => {
    const next = getLatestState();
    pauseAndGoHome(() => savePause(next, location, fromSavedAnalysis));
  };
  // IDS-146 RV-N03: explicit dismissal of a restored rally editor consumes
  // just that editor. It is not a new match action or a pause to Home.
  const dismissRestoredRallyEditor = (editor: RallyEditor, selection: RallySelection): boolean => {
    const next = getLatestState();
    const owned = readRestoredLive(next, restoredLiveSnapshot);
    if (JSON.stringify(owned?.selection?.editor) !== JSON.stringify(editor)) return true;
    if (view !== 'track' || reviewingFromHome.current || next !== gameState || !canConsumeEditor(next)) {
      notify(storageMessage);
      return false;
    }
    const stored = local.active;
    const saved = stored && resumeLocation(stored);
    if (
      !stored ||
      (stored.matchId ?? null) !== (next.matchId ?? null) ||
      currentSetNumber(stored) !== currentSetNumber(next)
    ) {
      notify(storageMessage);
      return false;
    }
    if ((saved?.page === 'live' || saved?.page === 'analysis') && saved.selection?.editor) {
      if (JSON.stringify(saved.selection.editor) !== JSON.stringify(editor)) {
        notify(storageMessage);
        return false;
      }
      const review = analysisResumeLocation(stored);
      const location: ResumeLocation =
        saved.page === 'live'
          ? {
              ...saved,
              selection,
              ...(saved.analysis ? { analysis: { ...(review ?? saved.analysis), selection } } : {}),
            }
          : { ...(review ?? saved), selection };
      if (!local.pauseActive(next, location)) {
        notify(storageMessage);
        return false;
      }
    } else if (saved && saved.page !== 'live' && saved.page !== 'analysis') {
      notify(storageMessage);
      return false;
    }
    rallySelection.current = selection;
    setRestoredLive((prev) => {
      const current = readRestoredLive(next, prev);
      return current && JSON.stringify(current.selection?.editor) === JSON.stringify(editor)
        ? bindRestoredLive(next, { ...current, selection })
        : prev;
    });
    return true;
  };
  const analysisLocation = (): Extract<ResumeLocation, { page: 'analysis' }> => ({
    page: 'analysis',
    mode: analysisMode,
    filter: analysisSet,
    betweenSets,
    selection: reportMatchId || preparationStep || matchOver ? undefined : rallySelection.current,
  });
  const pauseLive = (editor?: LiveEditorDraft, selection = rallySelection.current) =>
    pauseActive({
      page: 'live',
      selection,
      editor,
      analysis: editor && view === 'report' ? analysisLocation() : undefined,
    });
  const pauseHome = () => {
    if (view === 'report' && reportMatchId) {
      pauseAndGoHome(
        () => gameState === getSavedState() && local.pauseSavedAnalysis(reportMatchId, analysisLocation()),
        refreshMatches,
      );
    } else if (view === 'report' && matchExists) pauseActive(analysisLocation(), reviewingFromHome.current);
    else if (view === 'track' && matchExists && !matchOver) pauseLive();
    else setView('home');
  };
  const pauseSetup = (draft: SetupDraft) => {
    if (gameState.matchId === draft.id) pauseActive({ page: 'setup', draft });
    else pauseAndGoHome(() => local.saveCreationDraft(draft));
  };

  // IDS-146 RV-B07: visiting Team is not ownership of a paused editor.
  const storedForTeam = view === 'track' || view === 'report' ? local.active : null;
  const storedTeamResume =
    storedForTeam &&
    (storedForTeam.matchId ?? null) === (gameState.matchId ?? null) &&
    storedForTeam.setHistory.length === gameState.setHistory.length
      ? resumeLocation(storedForTeam)
      : undefined;
  const protectedRosterVisit =
    !!storedTeamResume &&
    restoredLive?.editor?.kind !== 'roster' &&
    (storedTeamResume.page === 'setup' ||
      storedTeamResume.page === 'starting' ||
      (storedTeamResume.page === 'live' && !!(storedTeamResume.editor || storedTeamResume.selection?.editor)));

  const closeRoster = () => {
    if (protectedRosterVisit) {
      setShowConfig(false);
      return;
    }

    const stored = local.active;
    const saved = stored && resumeLocation(stored);
    const resumed = restoredLive?.editor;

    if (saved?.page === 'live' && saved.editor?.kind === 'roster' && resumed?.kind === 'roster') {
      if (JSON.stringify(saved.editor.draft) !== JSON.stringify(resumed.draft)) {
        notify(storageMessage);
        return;
      }
      // B08: consume only the owned roster draft, retaining the
      // saved analysis preference and any other rally editor.
      const next = getLatestState();
      const selection = saved.selection?.editor ? saved.selection : (rallySelection.current ?? saved.selection);
      if (!canConsumeEditor(next) || !local.pauseActive(next, { page: 'live', selection })) {
        notify(storageMessage);
        return;
      }
    }

    setRestoredLive((prev) => consumeRestoredEditor(getLatestState(), prev, 'roster'));
    setShowConfig(false);
  };

  return {
    preparationStep,
    setNum,
    matchOver,
    showConfig,
    setShowConfig,
    showLineup,
    setShowLineup,
    showOppLineup,
    setShowOppLineup,
    opponentDraft,
    setOpponentDraft,
    restoredSetup,
    restoredPreparation,
    restoredLive,
    rallyResumeVersion,
    recordRallySelection,
    reportMatchId,
    analysisMode,
    analysisSet,
    setAnalysisSet,
    betweenSets,
    resetResume,
    clearRestoredSetup,
    clearRestoredLive,
    consumeEditor,
    setRestoredPreparation,
    openMatch,
    selectReportMatch,
    restoreMatchLocation,
    resumeTracking: matchOver ? pauseHome : resumeTracking,
    resumeCurrentMatch,
    openLiveAnalysis,
    showAnalysis,
    resumeCreation,
    newMatch,
    pauseHome,
    pauseSetup,
    pauseActive,
    pauseLive,
    dismissRestoredRallyEditor,
    protectedRosterVisit,
    closeRoster,
  };
}
