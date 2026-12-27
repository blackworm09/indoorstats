import type { ReactNode } from 'react';
import { t } from '../../i18n';
import { COURT_LAYOUT, type TeamSide } from '../../types';
import { ACCENT } from './lineupStyles';
import type { Candidate, Six } from './six';

/** Six positions as seen from the bench: net on top, P4 P3 P2 in front. */
const Court = ({ tile }: { tile: (slot: number) => ReactNode }) => (
  <div className="flex flex-col gap-3 border-t-3 border-ink pt-3">
    {COURT_LAYOUT.map((row, index) => (
      <div key={row[0]} className={`grid grid-cols-3 gap-2 ${index ? 'border-t border-dashed border-line pt-3' : ''}`}>
        {row.map((position) => tile(position - 1))}
      </div>
    ))}
  </div>
);

type TileProps = {
  slot: number;
  team: TeamSide;
  label: string;
  role: string | null; // null = empty position
  pressed: boolean;
  libero: boolean; // the libero comes in for her
  chosen: boolean; // only what is being edited gets the team color
  onTap: () => void;
};

function Tile({ slot, team, label, role, pressed, libero, chosen, onTap }: TileProps) {
  const accent = ACCENT[team];
  const border = chosen ? accent.border : role ? 'border-line' : 'border-dashed border-mute';
  const marked = chosen && libero && !pressed;
  return (
    <button
      type="button"
      data-lineup-pos={slot + 1}
      data-libero-replaced={libero || undefined}
      aria-pressed={pressed}
      onClick={onTap}
      className={`flex h-20 min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg border px-1 font-display font-bold ${border} ${marked ? accent.fill : ''}`}
    >
      <span className="text-caption tracking-widest text-mute">P{slot + 1}</span>
      <span className="max-w-full truncate text-xl leading-none uppercase">{label}</span>
      <span className={`text-caption tracking-widest ${marked ? accent.text : 'text-mute'}`}>
        {role && t(role)}
        {libero && ' · L ✓'}
      </span>
    </button>
  );
}

const labelOf = (id: string, player?: Candidate) =>
  !id ? '+' : id === '?' ? '?' : `#${player?.number ?? id} ${player?.name ?? ''}`.trim();

export function CourtSix({
  team,
  six,
  players,
  active,
  replacing,
  onTap,
}: {
  team: TeamSide;
  six: Six;
  players: readonly Candidate[];
  active: number | null;
  replacing: boolean; // the libero is open, so the court shows whom she comes in for
  onTap: (slot: number) => void;
}) {
  return (
    <Court
      tile={(slot) => {
        const id = six.ids[slot];
        const libero = !!id && six.replaces.includes(slot);
        return (
          <Tile
            key={slot}
            slot={slot}
            team={team}
            label={labelOf(
              id,
              players.find((player) => player.id === id),
            )}
            role={id ? six.roles[slot] : null}
            pressed={active === slot}
            libero={libero}
            chosen={replacing ? libero : active === slot}
            onTap={() => onTap(slot)}
          />
        );
      }}
    />
  );
}
