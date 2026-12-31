import type { TeamSide } from '../../contracts/lineup';
import type { QuickBlockId } from '../analysis/quickBlocks';

export const SECTIONS = [
  { id: 'attack', title: 'Attack', jump: 'Attack' },
  { id: 'attackRotations', title: 'Attack per rotation', jump: null }, // right below Attack
  { id: 'setter', title: 'Setter distribution', jump: 'Setter' },
  { id: 'reception', title: 'Reception', jump: 'Reception' },
  { id: 'serve', title: 'Serve', jump: 'Serve' },
  { id: 'rotations', title: 'Rotations', jump: 'Rotations' },
  { id: 'points', title: 'Points', jump: 'Points' },
  { id: 'rallies', title: 'Point history', jump: 'History' },
] as const;
export type SectionId = (typeof SECTIONS)[number]['id'] | 'overview';

/** Where Detail opens: one section of one team, with a player marked if her name was tapped. */
export interface DetailTarget {
  section: SectionId;
  team: TeamSide;
  player?: string;
}
export type OpenDetail = (target?: DetailTarget) => void;

const TARGETS: Record<QuickBlockId, DetailTarget> = {
  hitting: { section: 'attack', team: 'own' },
  serving: { section: 'serve', team: 'own' },
  setter: { section: 'setter', team: 'opponent' },
  reception: { section: 'reception', team: 'own' },
  rotations: { section: 'rotations', team: 'own' },
  history: { section: 'rallies', team: 'own' },
  setting: { section: 'setter', team: 'own' },
  theirs: { section: 'attack', team: 'opponent' },
  positions: { section: 'attack', team: 'own' },
  points: { section: 'overview', team: 'own' },
  players: { section: 'attack', team: 'own' },
  team: { section: 'overview', team: 'own' },
};

/** The same statistic on the Detail page. Serving pressure shows their passers as soon as they are tapped. */
export const detailTarget = (id: QuickBlockId, theirPassers: boolean): DetailTarget =>
  id === 'serving' && theirPassers ? { section: 'reception', team: 'opponent' } : TARGETS[id];

export const POSITIONS = ['OH', 'MB', 'OPP'] as const;
export const isPosition = (mark: string) => POSITIONS.some((position) => position === mark);
