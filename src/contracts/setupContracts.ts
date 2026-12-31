import type { OppLineup, SetLineup } from './lineup';

export type PreparationSaves = {
  onSaveOwn: (id: string, lineup: SetLineup, scout: boolean) => boolean;
  onSaveOpponent: (id: string, lineup: OppLineup) => boolean;
  onSaveOpponentStart?: (id: string, rotation: number | null) => boolean;
};
