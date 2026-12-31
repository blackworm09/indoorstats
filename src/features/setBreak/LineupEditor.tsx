import { ClearLineupButton } from '../../shared/ui/SetupActionBar';
import { RotateCcw, RotateCw } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { t } from '../../shared/i18n/i18n';
import type { TeamSide } from '../../contracts/lineup';
import { CourtSix } from './CourtSix';
import { byNumber, choose, firstPanel, tapCourt, type Panel } from './panel';
import { LiberoPanel, SlotPanel } from './LineupPanels';
import { PreparationActions, type PreparationNavigation } from './PreparationActions';
import { labeledButton as control } from '../../shared/ui/buttonStyles';
import { preparationCourt, scrollContent, contentPadding } from '../../shared/ui/layoutStyles';
import { ACCENT } from './lineupStyles';
import { clearSix, isComplete, rotate, rotatedSlot, setterRotation, type Candidate, type Six } from './six';

type Props = {
  navigation: PreparationNavigation;
  team: TeamSide;
  six: Six;
  onChange: (six: Six) => void;
  court: readonly Candidate[];
  liberos: readonly Candidate[];
  onAdd?: (player: Candidate) => boolean; // someone who is not in their roster yet
  confirmTarget?: string;
  confirmed: boolean;
  onConfirm: () => void;
  stats?: ReactNode; // stays in view the whole time
};

/** IDS-213: the one lineup screen, for our team and for a scouted opponent. */
export function LineupEditor({
  navigation,
  team,
  six,
  onChange,
  court,
  liberos,
  onAdd,
  confirmTarget,
  confirmed,
  onConfirm,
  stats,
}: Props) {
  const [panel, setPanel] = useState<Panel>(() => firstPanel(six));
  const [typed, setTyped] = useState<string | null>(null); // null = no number pad
  const accent = ACCENT[team];
  const open = (next: Panel) => {
    setPanel(next);
    setTyped(null);
  };
  const apply = (step: { six: Six; panel: Panel }) => {
    if (step.six !== six) onChange(step.six);
    open(step.panel);
  };
  const put = (player: Pick<Candidate, 'id' | 'role'>) => apply(choose({ six, panel }, player));
  const addNumber = (role: Candidate['role']) => {
    const player = onAdd && byNumber([...court, ...liberos], typed ?? '', role, onAdd);
    if (player) put(player);
  };
  const turn = (delta: 1 | -1) => {
    onChange(rotate(six, delta));
    if (panel?.kind === 'slot') setPanel({ kind: 'slot', slot: rotatedSlot(panel.slot, delta) });
  };
  const liberoOpen = panel?.kind === 'libero';
  const liberoMissing = !isComplete({ ...six, ids: six.ids.map((id) => id || '?') });
  const rotation = setterRotation(six);
  const liberoNumbers = [six.libero.rec, six.libero.def].flatMap(
    (id) => liberos.find((player) => player.id === id) ?? [],
  );
  const side = { accent, team, six, typed, setTyped, canAdd: !!onAdd };

  return (
    <div className="flex min-h-0 flex-1 flex-col" data-lineup-team={team}>
      <div data-preparation-content className={`@container/lineup ${scrollContent}`}>
        <div className={stats ? 'flex min-h-full flex-col @4xl/lineup:flex-row-reverse' : 'mx-auto max-w-2xl'}>
          <section
            aria-label={t('Lineup')}
            className={`flex min-w-0 shrink-0 flex-col gap-4 ${contentPadding} ${stats ? preparationCourt : ''}`}
          >
            <ClearLineupButton
              disabled={!six.ids.some(Boolean)}
              onClear={() => {
                onChange(clearSix(six));
                open({ kind: 'slot', slot: 0 });
              }}
            />
            <CourtSix
              team={team}
              six={six}
              players={court}
              active={panel?.kind === 'slot' ? panel.slot : null}
              replacing={liberoOpen && six.libero.mode !== 'none'}
              onTap={(slot) => apply(tapCourt({ six, panel }, slot))}
            />
            <div className="flex flex-wrap items-center gap-2">
              {([-1, 1] as const).map((delta) => {
                const Icon = delta < 0 ? RotateCcw : RotateCw;
                return (
                  <button
                    key={delta}
                    type="button"
                    data-lineup-rotate={delta}
                    onClick={() => turn(delta)}
                    aria-label={`${delta < 0 ? '−1' : '+1'} ${t(delta < 0 ? 'Rotate back' : 'Rotate forward')}`}
                    className={`${control} flex items-center gap-1.5 border-line`}
                  >
                    <Icon className="size-4" aria-hidden="true" /> {delta < 0 ? '−1' : '+1'}
                  </button>
                );
              })}
              {rotation && (
                <span data-lineup-rotation className={`font-display text-2xl leading-none font-bold ${accent.text}`}>
                  R{rotation}
                </span>
              )}
              <button
                type="button"
                data-lineup-libero
                aria-pressed={liberoOpen}
                onClick={() => open(liberoOpen ? null : { kind: 'libero', phase: 'rec' })}
                className={`${control} ml-auto normal-case ${liberoOpen ? accent.border : liberoMissing ? 'border-bad' : 'border-line'}`}
              >
                {t('Libero')}{' '}
                {liberoNumbers.map(({ number }) => `#${number}`).join(' · ') || <span className="text-mute">–</span>}
              </button>
            </div>
            {panel && (
              <div className="@container">
                {panel.kind === 'slot' ? (
                  <SlotPanel {...side} slot={panel.slot} court={court} onPick={put} onNumber={addNumber} />
                ) : (
                  <LiberoPanel
                    {...side}
                    liberos={liberos}
                    court={court}
                    phase={panel.phase}
                    onPhase={(phase) => setPanel({ kind: 'libero', phase })}
                    onChange={onChange}
                    onNumber={() => addNumber('libero')}
                  />
                )}
              </div>
            )}
          </section>
          {stats && <div className={`@container min-w-0 flex-1 ${contentPadding}`}>{stats}</div>}
        </div>
      </div>
      <PreparationActions
        navigation={navigation}
        editor={
          confirmed
            ? undefined
            : {
                confirmTarget,
                onConfirm,
                canConfirm: isComplete(six),
              }
        }
      />
    </div>
  );
}
