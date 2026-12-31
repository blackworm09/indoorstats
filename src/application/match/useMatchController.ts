import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { redoCandidate, undo } from '../../domain/match/matchEngine';
import type { GameState } from '../../contracts/match';
import type { ResumeLocation } from '../../contracts/resume';

// A failed write must never advance the saved snapshot.
interface MatchStorage {
  saveActive(state: GameState): boolean;
  pauseActive(state: GameState, location: ResumeLocation, fromSavedAnalysis: boolean): boolean;
}

export function useMatchController(readInitialState: () => GameState, local: MatchStorage) {
  const [gameState, setGameState] = useState(readInitialState);
  const lastSaved = useRef(gameState);
  const latestGame = useRef(gameState);
  useLayoutEffect(() => {
    latestGame.current = gameState;
  }, [gameState]);

  const [storageFailed, setStorageFailed] = useState(false);
  useEffect(() => {
    if (gameState === lastSaved.current) return;
    const saved = local.saveActive(gameState);
    if (saved) lastSaved.current = gameState;
    setStorageFailed(!saved);
  }, [gameState, local]);

  const [redoStack, setRedoStack] = useState<GameState[]>([]);
  const undoResult = useRef<GameState | null>(null);
  // Redo remains valid only at the snapshot produced by Undo or Redo.
  useEffect(() => {
    if (gameState !== undoResult.current && redoStack.length) setRedoStack([]);
  }, [gameState, redoStack.length]);

  const getSavedState = () => lastSaved.current;
  const getLatestState = () => latestGame.current;
  const acceptSavedState = (next: GameState) => {
    lastSaved.current = next;
    latestGame.current = next;
    setStorageFailed(false);
    setGameState(next);
  };

  const persistActive = (next: GameState) => {
    if (!local.saveActive(next)) return false;
    // Reject stale callbacks immediately and skip the effect write for this snapshot.
    acceptSavedState(next);
    return true;
  };

  const saveRoster = (expected: GameState, next: GameState) => lastSaved.current === expected && persistActive(next);

  const savePause = (expected: GameState, location: ResumeLocation, fromSavedAnalysis: boolean) => {
    if (latestGame.current !== expected || !local.pauseActive(expected, location, fromSavedAnalysis)) return false;
    // The adapter stores the resume context. The live snapshot stays in React.
    lastSaved.current = expected;
    setStorageFailed(false);
    return true;
  };

  const adoptSavedMatch = (next: GameState) => {
    undoResult.current = null;
    setRedoStack([]);
    acceptSavedState(next);
  };

  const rememberCorrection = (next: GameState, before: GameState) => {
    undoResult.current = next;
    setRedoStack([before]);
  };

  const undoLast = () => {
    const next = undo(gameState);
    if (typeof next === 'string') return next;
    if (next === gameState) return;
    setRedoStack((stack) => [...stack, gameState]);
    undoResult.current = next;
    setGameState(next);
  };

  const redoLast = () => {
    const top = redoCandidate(redoStack);
    if (!top) return;
    setRedoStack((stack) => stack.slice(0, -1));
    undoResult.current = top;
    setGameState(top);
  };

  return {
    gameState,
    setGameState,
    getSavedState,
    getLatestState,
    adoptSavedMatch,
    storageFailed,
    persistActive,
    saveRoster,
    savePause,
    canRedo: redoStack.length > 0,
    undoLast,
    rememberCorrection,
    redoLast,
  };
}
