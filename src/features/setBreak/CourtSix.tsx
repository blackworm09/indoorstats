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

export function CourtSix({
  team,
  six,
  players,
  active,
  onTap,
}: {
  team: TeamSide;
  six: Six;
  players: readonly Candidate[];
  active: number | null;
  onTap: (slot: number) => void;
}) {
  const accent = ACCENT[team];
  return (
    <Court
      tile={(slot) => {
        const id = six.ids[slot];
        const player = players.find((candidate) => candidate.id === id);
        const libero = !!id && six.replaces.includes(slot);
        return (
          <button
            key={slot}
            type="button"
            data-lineup-pos={slot + 1}
            data-libero-replaced={libero || undefined}
            aria-pressed={active === slot}
            onClick={() => onTap(slot)}
            className={`flex h-20 min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg border px-1 font-display font-bold ${active === slot || libero ? accent.border : id ? 'border-line' : 'border-dashed border-mute'} ${libero ? accent.fill : ''}`}
          >
            <span className="text-caption tracking-widest text-mute">P{slot + 1}</span>
            <span className="max-w-full truncate text-xl leading-none uppercase">
              {id ? `${id === '?' ? '?' : `#${player?.number ?? id}`} ${player?.name ?? ''}`.trim() : '+'}
            </span>
            <span className={`text-caption tracking-widest ${libero ? accent.text : 'text-mute'}`}>
              {id && t(six.roles[slot])}
              {libero && ' · L ✓'}
            </span>
          </button>
        );
      }}
    />
  );
}

/** Without scouting we only need to know where their setter starts. */
export function SetterStart({
  rotation,
  onPick,
}: {
  rotation: number | null;
  onPick: (rotation: number | null) => void;
}) {
  return (
    <section aria-label={t('Opponent starting rotation')} data-setter-start className="mx-auto w-full max-w-md p-4">
      <Court
        tile={(slot) => {
          const on = rotation === slot + 1;
          return (
            <button
              key={slot}
              type="button"
              data-setter-pos={slot + 1}
              aria-pressed={on}
              onClick={() => onPick(on ? null : slot + 1)}
              className={`flex h-20 flex-col items-center justify-center rounded-lg border font-display text-2xl leading-tight font-bold ${on ? 'border-secondary bg-secondary/10' : 'border-line'}`}
            >
              P{slot + 1}
              {on && <span className="text-secondary">{t('S')}</span>}
            </button>
          );
        }}
      />
      <p
        aria-live="polite"
        className={`pt-4 text-center font-display text-xl font-bold ${rotation ? 'text-secondary' : ''}`}
      >
        {rotation ? `R${rotation}` : t('Choose a setter starting position')}
      </p>
    </section>
  );
}
