import type { ReactNode } from 'react';
import type { TeamSide } from '../../contracts/lineup';
import { labeledButton } from './buttonStyles';

const teams = [
  { side: 'own', on: 'border-primary bg-primary text-background', off: 'border-line text-primary' },
  { side: 'opponent', on: 'border-secondary bg-secondary text-background', off: 'border-line text-secondary' },
] as const;

type Props = {
  team: TeamSide;
  onTeam: (side: TeamSide) => void;
  dataAttribute: `data-${string}`;
  children: (side: TeamSide) => ReactNode;
};

export function TeamSwitch({ team, onTeam, dataAttribute, children }: Props) {
  return teams.map(({ side, on, off }) => (
    <button
      key={side}
      type="button"
      {...{ [dataAttribute]: side }}
      aria-pressed={team === side}
      onClick={() => onTeam(side)}
      className={`${labeledButton} shrink-0 whitespace-nowrap ${team === side ? on : off}`}
    >
      {children(side)}
    </button>
  ));
}
