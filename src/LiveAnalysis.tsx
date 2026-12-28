import type { ComponentProps } from 'react';
import { TimeoutSheet } from './features/analysis/PauseSheet';
import { MatchAnalysis } from './MatchAnalysis';
import type { Pause } from './usePauseSheet';

type Props = Omit<ComponentProps<typeof MatchAnalysis>, 'showDetail'> &
  Pick<Pause, 'timeoutSheet' | 'showAnalysis' | 'resumeTracking'>;

export function LiveAnalysis({ timeoutSheet, showAnalysis, resumeTracking, ...analysis }: Props) {
  const { gameState, analysisSet } = analysis;
  return timeoutSheet && analysisSet !== null ? (
    <TimeoutSheet gameState={gameState} set={analysisSet} onAnalysis={showAnalysis} onLive={resumeTracking} />
  ) : (
    <MatchAnalysis {...analysis} showDetail={(target) => showAnalysis('detail', target)} />
  );
}
