import type { ReactNode } from 'react';
import { t } from '../../i18n';
import { LineupPlayerCard } from '../../LineupPlayerCard';
import { suggestStartingRoles } from '../../lineupSuggestions';
import { Keypad } from '../../OpponentEditorControls';
import { opponentCourtRole } from '../../opponentRoster';
import { compareJerseys } from '../../roster';
import type { Player, TeamSide } from '../../types';
import { ACCENT, control } from './lineupStyles';
import { toRole } from './opponents';
import { chooseMode, pickLibero, type Candidate, type Six } from './six';

const byJersey = (a: Candidate, b: Candidate) => compareJerseys(a.number, b.number);
const CARDS = 'grid grid-cols-2 gap-2 @md:grid-cols-3';

type SideProps = {
  accent: (typeof ACCENT)[TeamSide];
  team: TeamSide;
  six: Six;
  typed: string | null;
  setTyped: (typed: string | null) => void;
  canAdd: boolean;
};

function PanelTitle({ title, accent, typed, setTyped, canAdd }: { title: string } & Omit<SideProps, 'team' | 'six'>) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-2">
      <h2 className="font-display text-3xl font-bold uppercase tracking-label">{title}</h2>
      {canAdd && (
        <button
          type="button"
          data-lineup-new
          aria-pressed={typed !== null}
          onClick={() => setTyped(typed === null ? '' : null)}
          className={`${control} ${typed === null ? 'border-line' : accent.border}`}
        >
          {t('New #')}
        </button>
      )}
    </div>
  );
}
const NumberPad = ({
  typed,
  setTyped,
  onOk,
}: {
  typed: string;
  setTyped: (typed: string) => void;
  onOk: () => void;
}) => (
  <div className="w-full max-w-105">
    <Keypad value={typed} onChange={setTyped} onOk={onOk} okLabel="OK" />
  </div>
);
const Caption = ({ children, className = 'text-mute' }: { children: ReactNode; className?: string }) => (
  <h3 className={`font-display text-xs font-bold uppercase tracking-display-wide ${className}`}>{children}</h3>
);

export function SlotPanel({
  slot,
  court,
  onPick,
  onNumber,
  ...side
}: SideProps & {
  slot: number;
  court: readonly Candidate[];
  onPick: (player: Candidate) => void;
  onNumber: (role: Candidate['role']) => void;
}) {
  const { team, six, typed, setTyped, accent } = side;
  const wanted = suggestStartingRoles(
    six.ids.map((id, i) => (id && id !== '?' ? six.roles[i] : undefined)),
    slot,
  );
  const suggests = (player: Candidate) => wanted.includes(opponentCourtRole(player as Player)!);
  const players = [...court].sort(byJersey);
  const cards = (list: readonly Candidate[]) => (
    <div className={CARDS}>
      {list.map((player) => {
        const at = six.ids.indexOf(player.id);
        return (
          <LineupPlayerCard
            key={player.id}
            number={player.number}
            name={player.name}
            role={player.role}
            side={team}
            suggested={suggests(player)}
            selected={at === slot}
            occupiedPosition={at >= 0 && at !== slot ? at + 1 : undefined}
            onPick={() => onPick(player)}
          />
        );
      })}
    </div>
  );
  const suggested = players.filter(suggests);
  return (
    <div className="flex flex-col gap-3" data-lineup-picker>
      <PanelTitle {...side} title={`P${slot + 1}`} />
      {typed !== null ? (
        <NumberPad typed={typed} setTyped={setTyped} onOk={() => onNumber(toRole(wanted[0] ?? six.roles[slot]))} />
      ) : (
        <>
          {suggested.length > 0 && (
            <>
              <Caption className={accent.text}>{t('Suggested')}</Caption>
              {cards(suggested)}
              <Caption>{t('Others')}</Caption>
            </>
          )}
          {cards(players.filter((player) => !suggests(player)))}
        </>
      )}
    </div>
  );
}

export function LiberoPanel({
  liberos,
  court,
  phase,
  onPhase,
  onChange,
  onNumber,
  ...side
}: SideProps & {
  liberos: readonly Candidate[];
  court: readonly Candidate[];
  phase: 'rec' | 'def';
  onPhase: (phase: 'rec' | 'def') => void;
  onChange: (six: Six) => void;
  onNumber: () => void;
}) {
  const { accent, team, six, typed, setTyped } = side;
  const { mode } = six.libero;
  const toggle = (key: string, label: string, on: boolean, onClick: () => void) => (
    <button
      key={key}
      type="button"
      data-libero-option={key}
      aria-pressed={on}
      onClick={onClick}
      className={`${control} ${on ? accent.border : 'border-line'}`}
    >
      {t(label)}
    </button>
  );
  const names = six.replaces.flatMap((slot) => {
    const player = court.find(({ id }) => id === six.ids[slot]);
    return player ? [player.name || `#${player.number}`] : [];
  });
  return (
    <div className="flex flex-col gap-3" data-lineup-libero-panel>
      <PanelTitle {...side} title={t('Libero')} />
      {liberos.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {toggle('one', 'One libero', mode === 'one', () => {
            onPhase('rec');
            onChange(chooseMode(six, 'one'));
          })}
          {toggle('two', 'Two liberos', mode === 'two', () => onChange(chooseMode(six, 'two')))}
        </div>
      )}
      {mode === 'two' && (
        <div className="flex flex-wrap gap-2">
          {toggle('rec', 'Receive', phase === 'rec', () => onPhase('rec'))}
          {toggle('def', 'Defence', phase === 'def', () => onPhase('def'))}
        </div>
      )}
      {typed !== null ? (
        <NumberPad typed={typed} setTyped={setTyped} onOk={onNumber} />
      ) : liberos.length ? (
        <div className={CARDS}>
          {[...liberos].sort(byJersey).map((player) => (
            <LineupPlayerCard
              key={player.id}
              number={player.number}
              name={player.name}
              role={player.role}
              side={team}
              selected={six.libero[phase] === player.id}
              onPick={() => onChange(pickLibero(six, phase, player.id))}
            />
          ))}
        </div>
      ) : (
        team === 'own' && <p className="text-mute">{t('No libero in roster.')}</p>
      )}
      {mode !== 'none' && (
        <>
          <Caption>
            {t('Replaces')} · {six.replaces.length}/2
          </Caption>
          <p className="text-sm">{names.join(` ${t('and')} `) || t('Tap a player on the court.')}</p>
        </>
      )}
    </div>
  );
}
