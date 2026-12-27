import { X } from 'lucide-react';
import { t } from '../../i18n';
import type { TeamSide } from '../../types';
import { POSITIONS, SECTIONS, type SectionId } from './detailTarget';

const button =
  'min-h-11 shrink-0 rounded-lg border px-3 font-display text-sm font-bold uppercase tracking-label whitespace-nowrap';
const TEAMS = [
  { side: 'own', label: 'US', on: 'border-primary bg-primary text-background', off: 'border-line text-primary' },
  {
    side: 'opponent',
    label: 'THEM',
    on: 'border-secondary bg-secondary text-background',
    off: 'border-line text-secondary',
  },
] as const;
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
      className="sticky top-0 z-30 -mx-3 flex flex-wrap items-center gap-2 border-b border-line bg-background px-3 py-2 lg:-mx-4 lg:flex-nowrap lg:px-4"
    >
      {TEAMS.map(({ side, label, on, off }) => (
        <button
          key={side}
          type="button"
          data-detail-team={side}
          aria-pressed={team === side}
          onClick={() => onTeam(side)}
          className={`${button} ${team === side ? on : off}`}
        >
          {t(label)}
        </button>
      ))}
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
                  className={`${button} px-2.5 ${marked === position ? MARKED[team] : 'border-line'}`}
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
