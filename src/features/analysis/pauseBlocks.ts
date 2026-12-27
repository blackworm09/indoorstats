import type { QuickBlockId } from './quickBlocks';

export type PauseKind = 'timeout' | 'setBreak';

const SCOUTED: Record<PauseKind, readonly QuickBlockId[]> = {
  timeout: ['hitting', 'setter', 'serving', 'reception'],
  setBreak: ['hitting', 'serving', 'setter', 'reception', 'theirs', 'rotations', 'history'],
};
const UNSCOUTED: Record<PauseKind, readonly QuickBlockId[]> = {
  timeout: ['hitting', 'reception', 'serving', 'rotations'],
  setBreak: ['hitting', 'serving', 'reception', 'rotations', 'points', 'history'],
};
/** Fixed on purpose: there is no time to search during a pause. */
export const pauseBlocks = (kind: PauseKind, scouted: boolean) => (scouted ? SCOUTED : UNSCOUTED)[kind];
