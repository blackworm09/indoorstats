import { t } from './i18n';
import { COURT_LAYOUT, type Player, type SetLineup } from './types';

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];

// IDS-162: the confirmed lineup in the layout of the paper sheet, readable from the table while writing.
export function RefereeSheet({
  teamName,
  lineup,
  players,
  confirmed,
  onEdit,
}: {
  teamName: string;
  lineup: SetLineup;
  players: Player[];
  confirmed: boolean;
  onEdit: () => void;
}) {
  const find = (id: string | null | undefined) => players.find((player) => player.id === id);
  const liberos = [find(lineup.liberoId), find(lineup.libero2Id)].filter((player): player is Player => !!player);
  return (
    <section
      data-referee-sheet
      className="min-w-0 rounded-xl border-2 border-primary bg-card p-4 flex flex-col gap-4"
      aria-label={t('Lineup sheet')}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="min-w-0 font-display text-2xl font-bold text-primary wrap-anywhere">
          {teamName} <span className="sr-only">{t(confirmed ? 'Confirmed' : 'Not confirmed')}</span>
        </h2>
        <button
          type="button"
          onClick={onEdit}
          data-preparation-team="own"
          className="min-h-11 rounded-lg border border-line px-4 font-display font-bold"
        >
          {t('Change lineup')}
        </button>
      </div>
      <div className="grid grid-cols-3 gap-2 border-t-[3px] border-ink pt-4">
        {COURT_LAYOUT.flat().map((position) => {
          const player = find(lineup.positions[position - 1]);
          return (
            <div
              key={position}
              data-sheet-position={position}
              className="min-w-0 rounded-lg border border-line bg-background px-2 py-3 text-center"
            >
              <div className="font-display text-lg font-bold leading-none text-mute">{ROMAN[position - 1]}</div>
              <div className="my-1 font-display text-6xl font-bold leading-none tabular-nums sm:text-7xl lg:text-8xl">
                {player?.number.trim() || '–'}
              </div>
              <div className="truncate text-sm text-mute">{player?.name.trim()}</div>
            </div>
          );
        })}
      </div>
      <p className="font-display text-3xl font-bold tabular-nums">
        <span className="text-xl text-mute">{t('Libero')}</span>{' '}
        {liberos.length ? liberos.map((player) => player.number.trim() || '–').join(' · ') : '–'}
      </p>
    </section>
  );
}
