import { useState } from 'react';
import type { PauseKind } from './features/analysis/pauseBlocks';
import type { MatchView, useMatchResume } from './useMatchResume';

type Resume = Pick<ReturnType<typeof useMatchResume>, 'openLiveAnalysis' | 'showAnalysis' | 'resumeTracking'>;

/** IDS-213: the sheet covers the analysis after a timeout or a finished set, until someone leaves it. */
export function usePauseSheet(view: MatchView, { openLiveAnalysis, showAnalysis, resumeTracking }: Resume) {
  const [pauseSheet, setPauseSheet] = useState<PauseKind | null>(null);
  if (pauseSheet && view !== 'report') setPauseSheet(null);
  return {
    pauseSheet,
    resumeTracking,
    // Live scouting opens the analysis with a timeout, a finished set or the end of the match.
    openLiveAnalysis: (completedSet?: number, final?: boolean) => {
      openLiveAnalysis(completedSet, final);
      setPauseSheet(final ? null : completedSet === undefined ? 'timeout' : 'setBreak');
    },
    showAnalysis: (mode: 'quick' | 'detail') => {
      setPauseSheet(null);
      showAnalysis(mode);
    },
  };
}
export type Pause = ReturnType<typeof usePauseSheet>;
