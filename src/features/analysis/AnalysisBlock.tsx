import type { ComponentProps, ReactNode } from 'react';
import PointsDistribution from '../../PointsDistribution';
import { PlayerTable } from '../../QuickPlayerTable';
import type { GameState } from '../../types';
import {
  Block,
  ByPosition,
  Hitting,
  Reception,
  Rotations,
  Serving,
  SetterDistribution,
  SettingEfficiency,
  TeamPerformance,
  TheirAttack,
} from './AnalysisBlocks';
import { blockInfo, type QuickBlockId } from './quickBlocks';
import type { QuickData } from './quickData';
import { SetHistory } from './SetHistory';

const TEAM = { US: 'own', THEM: 'opponent', Both: 'both' } as const;
type Content = {
  data: QuickData;
  gameState: GameState;
  sets: readonly number[]; // shown in the point history
  brief?: boolean; // the pause sheets leave out side-out and break per rotation
};

const CONTENT: Record<QuickBlockId, (content: Content) => ReactNode> = {
  hitting: ({ data }) => <Hitting rows={data.hitting} />,
  serving: ({ data }) => <Serving data={data.serving} />,
  setter: ({ data }) => <SetterDistribution data={data.setter} />,
  reception: ({ data }) => <Reception data={data.reception} />,
  rotations: ({ data, brief }) => <Rotations rows={data.rotations} brief={brief} />,
  history: ({ gameState, sets }) => <SetHistory state={gameState} sets={sets} />,
  setting: ({ data }) => <SettingEfficiency rows={data.setters} />,
  theirs: ({ data }) => <TheirAttack rows={data.theirs} />,
  positions: ({ data }) => <ByPosition rows={data.positions} />,
  points: ({ data }) => <PointsDistribution compact result={data.points} />,
  players: ({ data, gameState }) => (
    <PlayerTable
      gameState={gameState}
      attacks={data.attacks}
      passes={data.passes}
      serves={data.serves}
      setters={data.setters}
      balance={data.balance}
      notes={false}
    />
  ),
  team: ({ data }) => <TeamPerformance data={data} />,
};

/** One statistic in its box, the same in Quick and in the pause sheets. */
export function AnalysisBlock({
  id,
  content,
  ...block
}: { id: QuickBlockId; content: Content } & Omit<ComponentProps<typeof Block>, 'title' | 'team' | 'children'>) {
  const { title, group } = blockInfo(id);
  return (
    <Block id={id} title={title} team={TEAM[group]} {...block}>
      {CONTENT[id](content)}
    </Block>
  );
}
