import { useState } from 'react';
import type { MatchView, useMatchResume } from './useMatchResume';

type Resume = Pick<
  ReturnType<typeof useMatchResume>,
  'openLiveAnalysis' | 'showAnalysis' | 'resumeTracking' | 'setRestoredPreparation'
>;

/** IDS-213: a timeout opens its sheet, a finished set opens the set break. */
export function usePauseSheet(
  view: MatchView,
  setView: (view: MatchView) => void,
  { openLiveAnalysis, showAnalysis, resumeTracking, setRestoredPreparation }: Resume,
) {
  const [timeoutSheet, setTimeoutSheet] = useState(false);
  if (timeoutSheet && view !== 'report') setTimeoutSheet(false);
  return {
    timeoutSheet,
    resumeTracking,
    // Live scouting opens the analysis with a timeout, a finished set or the end of the match.
    openLiveAnalysis: (completedSet?: number, final?: boolean) => {
      if (completedSet !== undefined && !final) {
        setRestoredPreparation(undefined);
        setView('starting');
        return;
      }
      openLiveAnalysis(completedSet, final);
      setTimeoutSheet(!final);
    },
    showAnalysis: (mode: 'quick' | 'detail') => {
      setTimeoutSheet(false);
      showAnalysis(mode);
    },
  };
}
export type Pause = ReturnType<typeof usePauseSheet>;
