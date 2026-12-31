import type { ComponentProps, ReactNode } from 'react';
import PointsDistribution from './PointsDistribution';
import { PlayerTable } from './QuickPlayerTable';
import type { GameState } from '../../contracts/match';
import type { TeamSide } from '../../contracts/lineup';
import { detailTarget, type OpenDetail } from '../detail/detailTarget';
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
  onPlayer?: (id: string, team: TeamSide) => void;
  brief?: boolean; // the pause sheets leave out side-out and break per rotation
};

const CONTENT: Record<QuickBlockId, (content: Content) => ReactNode> = {
  hitting: ({ data, onPlayer }) => <Hitting rows={data.hitting} onPlayer={onPlayer} />,
  serving: ({ data, onPlayer }) => <Serving data={data.serving} onPlayer={onPlayer} />,
  setter: ({ data, onPlayer }) => <SetterDistribution data={data.setter} onPlayer={onPlayer} />,
  reception: ({ data, onPlayer }) => <Reception data={data.reception} onPlayer={onPlayer} />,
  rotations: ({ data, brief }) => <Rotations rows={data.rotations} brief={brief} />,
  history: ({ gameState, sets }) => <SetHistory state={gameState} sets={sets} />,
  setting: ({ data, onPlayer }) => <SettingEfficiency rows={data.setters} onPlayer={onPlayer} />,
  theirs: ({ data, onPlayer }) => <TheirAttack rows={data.theirs} onPlayer={onPlayer} />,
  positions: ({ data }) => <ByPosition rows={data.positions} />,
  points: ({ data }) => <PointsDistribution compact result={data.points} />,
  players: ({ data, gameState, onPlayer }) => (
    <PlayerTable
      gameState={gameState}
      attacks={data.attacks}
      passes={data.passes}
      serves={data.serves}
      setters={data.setters}
      balance={data.balance}
      onPlayer={onPlayer && ((id) => onPlayer(id, 'own'))}
      notes={false}
    />
  ),
  team: ({ data }) => <TeamPerformance data={data} />,
};

/** One statistic in its box, the same in Quick and in the pause sheets. The box and every name lead to Detail. */
export function AnalysisBlock({
  id,
  content,
  onDetail,
  ...block
}: { id: QuickBlockId; content: Omit<Content, 'onPlayer'>; onDetail: OpenDetail } & Omit<
  ComponentProps<typeof Block>,
  'title' | 'team' | 'onDetail' | 'children'
>) {
  const { title, group } = blockInfo(id);
  const target = detailTarget(id, content.data.serving.their);
  const onPlayer = (player: string, team: TeamSide) => onDetail({ ...target, team, player });
  return (
    <Block id={id} title={title} team={TEAM[group]} onDetail={() => onDetail(target)} {...block}>
      {CONTENT[id]({ ...content, onPlayer })}
    </Block>
  );
}
