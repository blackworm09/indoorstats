import { TeamSwitch } from '../../shared/ui/TeamSwitch';
import { labeledButton } from '../../shared/ui/buttonStyles';
import { X } from 'lucide-react';
import { t } from '../../shared/i18n/i18n';
import type { TeamSide } from '../../contracts/lineup';
import { POSITIONS, SECTIONS, type SectionId } from './detailTarget';

const button = `${labeledButton} shrink-0 whitespace-nowrap`;
const MARKED = { own: 'border-primary', opponent: 'border-secondary' } as const;

type Props = {
  team: TeamSide;
  onTeam: (team: TeamSide) => void;
  empty: boolean; // nothing to jump to
  onJump: (section: SectionId) => void;
  marked: string | null; // a position or a player
  markedName: string | null; // only for a player
  onMark: (mark: string) => void;
};

/** Stays at the top: which team, which section, who is marked. */
export function DetailBar({ team, onTeam, empty, onJump, marked, markedName, onMark }: Props) {
  return (
    <div
      data-detail-bar={team}
      className="sticky top-0 z-30 -mx-page flex flex-wrap items-center gap-2 border-b border-line bg-background px-page py-2 lg:flex-nowrap"
    >
      <TeamSwitch team={team} onTeam={onTeam} dataAttribute="data-detail-team">
        {(side) => t(side === 'own' ? 'US' : 'THEM')}
      </TeamSwitch>
      {!empty && (
        <>
          <nav
            aria-label={t('Sections')}
            className="order-last flex w-full min-w-0 gap-1.5 overflow-x-auto lg:order-none lg:w-auto lg:flex-1"
          >
            {SECTIONS.map(
              ({ id, jump }) =>
                jump && (
                  <button
                    key={id}
                    type="button"
                    data-jump={id}
                    onClick={() => onJump(id)}
                    className={`${button} border-line`}
                  >
                    {t(jump)}
                  </button>
                ),
            )}
          </nav>
          <div className="ml-auto flex gap-1.5">
            {markedName && marked ? (
              <button
                type="button"
                data-unmark
                aria-label={t('{name}: remove mark', { name: markedName })}
                onClick={() => onMark(marked)}
                className={`${button} flex max-w-40 items-center gap-1.5 ${MARKED[team]}`}
              >
                <span className="truncate">{markedName}</span> <X aria-hidden="true" className="size-4 shrink-0" />
              </button>
            ) : (
              POSITIONS.map((position) => (
                <button
                  key={position}
                  type="button"
                  data-mark={position}
                  aria-pressed={marked === position}
                  onClick={() => onMark(position)}
                  className={`${button} ${marked === position ? MARKED[team] : 'border-line'}`}
                >
                  {t(position)}
                </button>
              ))
            )}
          </div>
        </>
      )}
    </div>
  );
}
