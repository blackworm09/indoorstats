import type { ComponentProps } from 'react';
import { PauseSheet } from './features/analysis/PauseSheet';
import { MatchAnalysis } from './MatchAnalysis';
import type { Pause } from './usePauseSheet';

type Props = Omit<ComponentProps<typeof MatchAnalysis>, 'showDetail'> &
  Pick<Pause, 'pauseSheet' | 'showAnalysis' | 'resumeTracking'>;

export function LiveAnalysis({ pauseSheet, showAnalysis, resumeTracking, ...analysis }: Props) {
  const { gameState, analysisSet } = analysis;
  return pauseSheet && analysisSet !== null ? (
    <PauseSheet
      kind={pauseSheet}
      gameState={gameState}
      set={analysisSet}
      onAnalysis={showAnalysis}
      onLive={resumeTracking}
    />
  ) : (
    <MatchAnalysis {...analysis} showDetail={() => showAnalysis('detail')} />
  );
}
