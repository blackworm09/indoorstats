import { useState } from 'react';
import type { DetailTarget } from '../detail/detailTarget';
import type { MatchView, useMatchResume } from '../../application/resume/useMatchResume';

type Resume = Pick<
  ReturnType<typeof useMatchResume>,
  'openLiveAnalysis' | 'showAnalysis' | 'resumeTracking' | 'setRestoredPreparation' | 'analysisMode' | 'pauseHome'
>;
type Mode = 'quick' | 'detail';
/** What Back can lead to from the analysis. */
type Screen = 'home' | 'live' | 'timeout' | Mode;

/** IDS-213: a timeout opens its sheet, a finished set opens the set break. */
export function usePauseSheet(
  view: MatchView,
  setView: (view: MatchView) => void,
  { openLiveAnalysis, showAnalysis, resumeTracking, setRestoredPreparation, analysisMode, pauseHome }: Resume,
) {
  const [timeoutSheet, setTimeoutSheet] = useState(false);
  const [detailTarget, setDetailTarget] = useState<DetailTarget>();
  const [seen, setSeen] = useState(view);
  const [trail, setTrail] = useState<readonly Screen[]>([]);
  if (timeoutSheet && view !== 'report') setTimeoutSheet(false);
  if (seen !== view) {
    setSeen(view);
    setTrail([seen === 'home' ? 'home' : 'live']);
  }
  const show = (mode: Mode, target?: DetailTarget) => {
    setTimeoutSheet(false);
    setDetailTarget(target);
    showAnalysis(mode);
  };
  const openTimeout = () => {
    openLiveAnalysis();
    setTimeoutSheet(true);
  };
  const leadTo: Record<Screen, () => void> = {
    home: pauseHome,
    live: resumeTracking,
    timeout: openTimeout,
    quick: () => show('quick'),
    detail: () => show('detail'),
  };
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
    detailTarget,
    showAnalysis: (mode: Mode, target?: DetailTarget) => {
      const here: Screen = timeoutSheet ? 'timeout' : analysisMode;
      if (view === 'report' && here !== mode) setTrail((screens) => [...screens, here]);
      show(mode, target);
    },
    /** One screen back in the analysis. */
    backTarget: { home: 'Home', live: 'Live', timeout: 'Timeout', quick: 'Quick', detail: 'Detail' }[
      trail.at(-1) ?? 'live'
    ],
    backInAnalysis: () => {
      setTrail(trail.slice(0, -1));
      leadTo[trail.at(-1) ?? 'live']();
    },
  };
}
export type Pause = ReturnType<typeof usePauseSheet>;
