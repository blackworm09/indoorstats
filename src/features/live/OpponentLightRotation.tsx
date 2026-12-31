import { courtRow } from '../../shared/ui/courtStyles';
import { RotateCcw, RotateCw } from 'lucide-react';
import type { ReactNode } from 'react';
import { t } from '../../shared/i18n/i18n';
import { attackLayout } from '../../domain/rally/attackOrder';
import { courtChipClass, courtTileClass, CourtTileText } from './LiveCourtParts';
import { COURT_LAYOUT } from '../../contracts/lineup';
import { lightRoles, ROTATIONS, type LightRotation } from '../../domain/lineup/opponentRotation';

// IDS-161: R1-R6 or unknown. Used in the set preparation and in the opponent's team sheet without scouting.
export function RotationPicker({
  value,
  onPick,
  label,
}: {
  value: number | null;
  onPick: (rotation: number | null) => void;
  label: string;
}) {
  const chip = (on: boolean) =>
    `h-control min-w-control rounded-control px-3 font-display text-lg font-bold ${
      on ? 'bg-secondary text-background' : 'border border-line'
    }`;
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2" data-opponent-rotation-picker>
      {ROTATIONS.map((rotation) => (
        <button
          key={rotation}
          type="button"
          aria-pressed={value === rotation}
          onClick={() => onPick(rotation)}
          className={chip(value === rotation)}
        >
          R{rotation}
        </button>
      ))}
      <button type="button" aria-pressed={value === null} onClick={() => onPick(null)} className={chip(value === null)}>
        {t('Unknown')}
      </button>
    </div>
  );
}

export function OpponentStartCard({
  name,
  value,
  onPick,
}: {
  name: string;
  value: number | null;
  onPick: (rotation: number | null) => void;
}) {
  return (
    <section
      data-opponent-start
      className="min-w-0 w-full rounded-xl border-2 border-secondary bg-card p-4 flex flex-col gap-3"
    >
      <h2 className="font-display text-xl font-bold text-secondary">{name}</h2>
      <p className="text-sm text-ink">{t('Starting rotation')}</p>
      <RotationPicker value={value} onPick={onPick} label={t('Opponent starting rotation')} />
    </section>
  );
}

export function DoubleSwitchButton({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={on}
      data-double-switch
      className={`${courtChipClass('opponent')} ${on ? 'bg-secondary !text-background' : ''}`}
    >
      {t('Double switch')}
    </button>
  );
}

// Their court without scouting: the standard roles for the known rotation. The double switch swaps setter and opposite.
export function OpponentLightCourt({
  current,
  attacking,
  onRotate,
  doubleSwitch,
  hideControls = false,
}: {
  current: LightRotation & { rotation: number };
  attacking: boolean;
  onRotate: (delta: 1 | -1) => void;
  doubleSwitch: ReactNode;
  hideControls?: boolean;
}) {
  const roles = lightRoles(current);
  const layout = attacking ? attackLayout(roles) : COURT_LAYOUT;
  return (
    <div className="flex flex-col gap-3" data-opponent-light-court>
      {!hideControls && (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onRotate(-1)}
            aria-label={`−1 ${t('Their rotation back')}`}
            className={`${courtChipClass('opponent')} flex items-center gap-1`}
          >
            <RotateCcw className="size-3.5 shrink-0" />
            −1
          </button>
          <button
            type="button"
            onClick={() => onRotate(1)}
            aria-label={`+1 ${t('Their rotation forward')}`}
            className={`${courtChipClass('opponent')} flex items-center gap-1`}
          >
            <RotateCw className="size-3.5 shrink-0" />
            +1
          </button>
          <span
            data-light-rotation
            className="flex-1 text-center font-display text-lg font-bold tracking-label-wide text-secondary"
          >
            <span className="sr-only">{t('Opponent')} </span>R{current.rotation}
          </span>
          {doubleSwitch}
        </div>
      )}
      <div className="space-y-2.5">
        {layout.map((row, r) => (
          <div key={row.includes(3) ? 'front' : 'back'} className={courtRow(r)}>
            {row.map((position) => {
              const role = roles[position - 1];
              return (
                <div
                  key={position}
                  data-light-position={position}
                  data-light-role={role}
                  className={courtTileClass({
                    team: 'opponent',
                    selected: false,
                    libero: false,
                    expected: false,
                    receiving: false,
                    dimmed: false,
                  })}
                >
                  <CourtTileText
                    team="opponent"
                    pos={attacking ? null : position}
                    main={t(role)}
                    isNumber
                    playerRole={null}
                    selected={role === 'S'}
                  />
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
