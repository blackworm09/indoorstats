import { tileBase } from '../../shared/ui/courtStyles';
import type { ReactNode } from 'react';
import { RotateCcw, RotateCw } from 'lucide-react';
import { t } from '../../shared/i18n/i18n';
import type { TeamSide } from '../../contracts/lineup';

// IDS-132: both live courts share one design. Only the team accent differs: orange = us, purple = them.
const ACCENT = {
  own: {
    text: 'text-primary',
    frame: 'border border-primary/50 text-primary',
    selected: 'border-emphasis border-primary',
    soft: 'bg-primary/10',
    expected: 'bg-primary/25',
  },
  opponent: {
    text: 'text-secondary',
    frame: 'border border-secondary/50 text-secondary',
    selected: 'border-emphasis border-secondary',
    soft: 'bg-secondary/10',
    expected: 'bg-secondary/25',
  },
} as const;

const BUTTON = 'min-h-control-compact rounded-control font-display font-bold';

export function CourtBar({
  team,
  rotation,
  onRotate,
  onLineup,
  children,
  canRotate = true,
  light = false,
}: {
  team: TeamSide;
  rotation: string;
  onRotate: (delta: 1 | -1) => void;
  onLineup: () => void;
  children?: ReactNode;
  canRotate?: boolean;
  light?: boolean;
}) {
  const { frame } = ACCENT[team];
  const own = team === 'own';
  return (
    <div className={`flex min-w-0 items-center gap-1 ${own ? 'justify-start' : 'justify-end'}`} data-court-bar={team}>
      <button
        type="button"
        disabled={!canRotate}
        onClick={() => onRotate(-1)}
        aria-label={`−1 ${t(own ? 'Rotate back' : 'Their rotation back')}`}
        data-opp-rot-minus={own ? undefined : true}
        className={`${BUTTON} ${frame} px-1.5 sm:px-2 text-xs flex items-center gap-0.5 whitespace-nowrap disabled:opacity-30`}
      >
        <RotateCcw className="w-3.5 h-3.5 shrink-0" />
        −1
      </button>
      <button
        type="button"
        onClick={onLineup}
        aria-label={`${t(own ? 'Our team' : 'Their team')} ${rotation}`}
        data-opp-rotation={own ? undefined : true}
        className={`${BUTTON} ${frame} px-1 sm:px-2 text-sm sm:text-lg tracking-label-compact sm:tracking-label-wide uppercase whitespace-nowrap`}
      >
        <span data-rotation={own ? true : undefined} data-light-rotation={light ? true : undefined}>
          {rotation}
        </span>
      </button>
      <button
        type="button"
        disabled={!canRotate}
        onClick={() => onRotate(1)}
        aria-label={`+1 ${t(own ? 'Rotate forward' : 'Their rotation forward')}`}
        data-opp-rot-plus={own ? undefined : true}
        className={`${BUTTON} ${frame} px-2 sm:px-2.5 text-xs flex items-center gap-1 whitespace-nowrap disabled:opacity-30`}
      >
        <RotateCw className="w-3.5 h-3.5 shrink-0" />
        +1
      </button>
      {children}
    </div>
  );
}

export const courtChipClass = (team: TeamSide) =>
  `${BUTTON} ${ACCENT[team].frame} px-2 sm:px-3 text-xs tracking-label-compact sm:tracking-label-wide uppercase whitespace-nowrap`;

// heated = the tile carries the attack-share background, so selection and text need the lighter tones
export function courtTileClass({
  team,
  selected,
  libero,
  expected,
  receiving,
  dimmed,
  heated = false,
}: {
  team: TeamSide;
  selected: boolean;
  libero: boolean;
  expected: boolean;
  receiving: boolean;
  dimmed: boolean;
  heated?: boolean;
}): string {
  const a = ACCENT[team];
  const border = selected
    ? heated
      ? 'border-emphasis border-[#D9C2FF]'
      : a.selected
    : libero
      ? 'border border-dashed border-mute'
      : 'border border-line';
  const background = expected ? a.expected : selected && !receiving ? a.soft : '';
  // IDS-130: the dashed libero frame stays clearly visible, only her number and role are greyed out
  const dim = !dimmed ? '' : libero ? '[&>*]:opacity-35' : 'opacity-35';
  return `min-h-court-tile! xl:min-h-court-tile-lg! ${tileBase} transition-none select-none ${border} ${background} ${dim}`;
}

const SMALL = 'font-display text-caption leading-none tracking-widest whitespace-nowrap';

export function CourtTileText({
  team,
  pos,
  main,
  isNumber,
  playerRole,
  selected,
  heated = false,
  children,
}: {
  team: TeamSide;
  pos: number | null;
  main: string;
  isNumber: boolean;
  playerRole: string | null;
  selected: boolean;
  heated?: boolean;
  children?: ReactNode;
}) {
  const small = `${SMALL} font-semibold ${heated ? 'text-ink' : 'text-mute'}`;
  return (
    <>
      {pos !== null && <span className={small}>P{pos}</span>}
      <span
        data-jersey={team === 'own' ? true : undefined}
        className={`font-display ${isNumber ? 'text-[34px] xl:text-[40px]' : 'text-lg xl:text-xl uppercase'} font-bold leading-none truncate max-w-full ${selected && !heated ? ACCENT[team].text : ''}`}
      >
        {main}
      </span>
      {playerRole && <span className={small}>{playerRole}</span>}
      {children}
    </>
  );
}
