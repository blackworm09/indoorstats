import { useEffect, useState } from 'react';
import { t } from '../../shared/i18n/i18n';
import { localDate } from '../../domain/match/matchDate';
import {
  confirmOpponentPreparation,
  confirmOwnPreparation,
  reconfirmPreparation,
  confirmSetOwnPreparation,
  confirmSetOpponentPreparation,
  confirmOpponentStart,
} from '../../domain/match/setup';
import { validPreparedMatch } from '../../domain/match/preparedMatch';
import { hasStoredMatch, storedMatchStatus } from '../../domain/match/matchStatus';
import { type openLocalData } from '../../infrastructure/persistence/storage';
import type { PreparationSaves } from '../../contracts/setupContracts';
import type { GameState } from '../../contracts/match';
import type { OppLineup, Player, SetLineup, Team } from '../../contracts/lineup';
import type { useMatchController } from './useMatchController';

type LocalData = ReturnType<typeof openLocalData>;
type Match = Pick<
  ReturnType<typeof useMatchController>,
  'gameState' | 'getSavedState' | 'storageFailed' | 'persistActive' | 'adoptSavedMatch'
>;
type ResumeDestination = 'setup' | 'starting' | 'track' | 'report';
export type MatchConfirmation = { message: string; confirmLabel: string; onConfirm: () => void };

export const storageMessage =
  'Changes could not be saved on this device. Check available storage or reload if another tab changed the data.';

function freshState(players: Player[]): GameState {
  return {
    players,
    events: [],
    setHistory: [],
    sets: { own: 0, opponent: 0 },
    matchDate: localDate(),
    opponentName: '',
    autoScore: true,
    subLimit: 8,
    pending: null,
    lineups: {},
    templateLineup: null,
  };
}

// Pre-rotation saves used a single 'hitter' role
export const readPlayers = (players: Player[]): Player[] =>
  players.map((p, index) => ({
    ...p,
    slot: p.slot ?? index + 1,
    role: (p.role as string) === 'hitter' ? 'outside' : p.role,
  }));

export function readMatch(state: GameState, fallbackTeamId?: string, fallbackTeamName?: string): GameState {
  return {
    ...freshState([]),
    ...state,
    players: readPlayers(state.players),
    lineups: state.lineups ?? {},
    teamId: state.teamId ?? fallbackTeamId,
    teamName: state.teamName ?? fallbackTeamName,
  };
}

export function readActiveMatch(local: LocalData, state: GameState | null): GameState {
  if (!state) return freshState([]);
  const teamId = state.teamId ?? (state.matchId ? undefined : (local.legacyTeamId ?? undefined));
  return readMatch(state, teamId, local.teams?.find((team) => team.id === teamId)?.name);
}

export function useMatchLifecycle(
  local: LocalData,
  match: Match,
  {
    notify,
    confirm,
    describeMatch,
    resetMatchUi,
  }: {
    notify: (message: string) => void;
    confirm: (confirmation: MatchConfirmation) => void;
    describeMatch: (state: GameState, savedTeamName?: string) => { title: string };
    resetMatchUi: () => void;
  },
) {
  const { gameState, getSavedState, storageFailed, persistActive, adoptSavedMatch } = match;
  const [matches, setMatches] = useState(local.matches);
  const refreshMatches = () => setMatches(local.matches);
  const matchExists = hasStoredMatch(gameState);
  const [cleanupFailed, setCleanupFailed] = useState(false);
  const [storageConflict, setStorageConflict] = useState(() => !local.invalid && !local.isLifecycleCurrent());
  const syncStorageConflict = () => setStorageConflict(!local.invalid && !local.isLifecycleCurrent());
  useEffect(() => {
    const sync = () => setStorageConflict(!local.invalid && !local.isLifecycleCurrent());
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [local]);
  const pendingCleanup = local.legacyCleanupPending;

  const persistMatch = (next: GameState) => {
    if (persistActive(next)) return true;
    notify(storageMessage);
    return false;
  };

  const lifecycleBlocked = local.invalid || local.lifecycleConflict || storageConflict || storageFailed;

  const canChangeMatches = () => {
    if (gameState !== getSavedState() || storageFailed) {
      notify(storageMessage);
      return false;
    }
    if (!local.isLifecycleCurrent()) {
      setStorageConflict(!local.invalid);
      notify(storageMessage);
      return false;
    }
    return true;
  };

  const requestDeleteMatch = (id: string | null, onDeleted: () => void) => {
    const archived = id === null ? undefined : matches.find((match) => match.id === id);
    if ((id !== null && !archived) || (id === null && !matchExists) || !canChangeMatches()) return;
    const activeId = gameState.matchId ?? null;
    const { title } = describeMatch(archived?.state ?? gameState, archived?.teamName);
    confirm({
      message: t('Permanently delete {match}? This cannot be undone.', { match: title }),
      confirmLabel: t('Delete'),
      onConfirm: () => {
        if (!canChangeMatches()) return;
        const deleted = id === null ? local.deleteActiveMatch(activeId) : local.deleteSavedMatch(id);
        if (!deleted) {
          notify(storageMessage);
          return;
        }
        if (id === null) adoptActiveMatch(freshState([]));
        else refreshMatches();
        onDeleted();
      },
    });
  };

  const requestResumeSavedMatch = (id: string, restore: (state: GameState) => ResumeDestination) => {
    const target = matches.find((match) => match.id === id);
    if (!target || storedMatchStatus(target.state) === 'completed' || !canChangeMatches()) return;
    const { title } = describeMatch(target.state, target.teamName);
    confirm({
      message: t('Continue {match}? The current match, if any, will be moved to the archive.', { match: title }),
      confirmLabel: t('Resume'),
      onConfirm: () => {
        if (!canChangeMatches()) return;
        const result = local.resumeArchivedMatch(id);
        if (!result.ok) {
          notify(storageMessage);
          return;
        }
        const next = readActiveMatch(local, local.active);
        adoptActiveMatch(next);
        const destination = restore(next);
        if (result.cleanupPending) {
          setCleanupFailed(true);
          if (destination === 'starting' || destination === 'setup') {
            notify('The match was recovered. Cleanup of the old copy is still pending.');
          }
        }
      },
    });
  };

  const requestDeleteCreation = (onDeleted: () => void) => {
    const draft = local.creationDraft;
    if (!draft || !canChangeMatches()) return;
    confirm({
      message: t('Permanently delete the unfinished match setup?'),
      confirmLabel: t('Delete setup draft'),
      onConfirm: () => {
        if (!canChangeMatches()) return;
        if (!local.deleteCreationDraft(draft.id)) {
          notify(storageMessage);
          return;
        }
        onDeleted();
      },
    });
  };

  const prepareMatch = (team: Team, players: Player[], opponent: string, date: string): GameState => {
    return {
      ...freshState(players),
      activeRosterIds: players.map((p) => p.id),
      matchDate: date,
      opponentName: opponent,
      teamId: team.id,
      teamName: team.name,
      subLimit: team.subLimit,
      autoScore: gameState.autoScore,
    };
  };
  // Keep the entire previously saved match until roster confirmation succeeds.
  // Ref equality also rejects a second click before React has rendered the committed state.
  const prepareAndSaveMatch = (draft: GameState): boolean => {
    if (!validPreparedMatch(draft)) return false;
    if (gameState !== getSavedState() || storageFailed) {
      notify(storageMessage);
      return false;
    }
    if (local.invalid || local.lifecycleConflict) {
      notify(storageMessage);
      return false;
    }
    if (draft.matchId === gameState.matchId) {
      const next = reconfirmPreparation(gameState, draft);
      if (!next) return false;
      if (!local.isLifecycleCurrent()) {
        notify(storageMessage);
        return false;
      }
      return persistMatch(next);
    }
    if (!local.createPreparedMatch(draft)) {
      notify(storageMessage);
      return false;
    }
    adoptActiveMatch(draft);
    return true;
  };

  function adoptActiveMatch(next: GameState) {
    adoptSavedMatch(next);
    refreshMatches();
    setStorageConflict(false);
    setCleanupFailed(false);
    resetMatchUi();
  }
  const confirmPreparedOwn = (id: string, lineup: SetLineup, scout: boolean): boolean => {
    if (gameState !== getSavedState() || storageFailed) {
      notify(storageMessage);
      return false;
    }
    if (!local.isLifecycleCurrent()) {
      notify(storageMessage);
      return false;
    }
    const next = confirmOwnPreparation(gameState, id, lineup, scout);
    return !!next && persistMatch(next);
  };
  const confirmPreparedOpponent = (id: string, lineup: OppLineup): boolean => {
    if (gameState !== getSavedState() || storageFailed) {
      notify(storageMessage);
      return false;
    }
    if (!local.isLifecycleCurrent()) {
      notify(storageMessage);
      return false;
    }
    const next = confirmOpponentPreparation(gameState, id, lineup);
    return !!next && persistMatch(next);
  };

  const confirmSetOwn = (id: string, lineup: SetLineup): boolean => {
    if (gameState !== getSavedState() || storageFailed || !local.isLifecycleCurrent()) {
      notify(storageMessage);
      return false;
    }
    const next = confirmSetOwnPreparation(gameState, id, lineup);
    return !!next && persistMatch(next);
  };
  const confirmSetOpponent = (id: string, lineup: OppLineup): boolean => {
    if (gameState !== getSavedState() || storageFailed || !local.isLifecycleCurrent()) {
      notify(storageMessage);
      return false;
    }
    const next = confirmSetOpponentPreparation(gameState, id, lineup);
    return !!next && persistMatch(next);
  };

  const confirmOpponentStartRotation = (id: string, rotation: number | null): boolean => {
    if (gameState !== getSavedState() || storageFailed || !local.isLifecycleCurrent()) {
      notify(storageMessage);
      return false;
    }
    const next = confirmOpponentStart(gameState, id, rotation);
    return !!next && persistMatch(next);
  };

  const retryCleanup = () => {
    if (!canChangeMatches()) return;
    const remaining = local.legacyCleanupPending;
    const failed = remaining.some((id) => !local.retryLegacyCleanup(id));
    setCleanupFailed(failed);
    refreshMatches();
  };

  const requestEndMatch = (id: string | null, onEnded: () => void) => {
    const archive = id === null ? undefined : matches.find((item) => item.id === id);
    const target = id === null ? gameState : archive?.state;
    if (!target || storedMatchStatus(target) !== 'in-progress' || !canChangeMatches()) return;
    const { title } = describeMatch(target, archive?.teamName);
    confirm({
      message: t('End {match} early? Recorded data stays available for analysis. You cannot resume this match.', {
        match: title,
      }),
      confirmLabel: t('End match early'),
      onConfirm: () => {
        if (!canChangeMatches()) return;
        if (id === null) {
          if (!persistMatch({ ...gameState, endedEarly: true, resume: undefined })) return;
        } else {
          if (!local.endArchivedMatch(id)) return notify(storageMessage);
          refreshMatches();
        }
        onEnded();
      },
    });
  };

  const preparationSaves: PreparationSaves = {
    onSaveOwn: confirmSetOwn,
    onSaveOpponent: confirmSetOpponent,
    onSaveOpponentStart: confirmOpponentStartRotation,
  };

  return {
    preparationSaves,
    matches,
    refreshMatches,
    matchExists,
    lifecycleBlocked,
    storageConflict,
    syncStorageConflict,
    cleanupFailed,
    pendingCleanup,
    retryCleanup,
    canChangeMatches,
    persistMatch,
    prepareMatch,
    prepareAndSaveMatch,
    requestEndMatch,
    endActiveMatch:
      !lifecycleBlocked && storedMatchStatus(gameState) === 'in-progress'
        ? (onEnded: () => void) => requestEndMatch(null, onEnded)
        : undefined,
    requestDeleteMatch,
    requestResumeSavedMatch,
    requestDeleteCreation,
    confirmPreparedOwn,
    confirmPreparedOpponent,
  };
}
