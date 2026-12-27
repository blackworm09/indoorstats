import { Users } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ComponentProps } from 'react';
import { uid } from '../../eventId';
import { t } from '../../i18n';
import QuickAnalysisView from '../../QuickAnalysisView';
import ReportView from '../../ReportView';
import { SetTactics, type TacticsFilter } from '../../SetTactics';
import type { PreparationSaves } from '../../setupContracts';
import type { GameState, OpponentRosterPlayer, PreparedDraft, TeamSide } from '../../types';
import { PauseBlocks } from '../analysis/PauseSheet';
import type { DetailTarget, OpenDetail } from '../detail/detailTarget';
import { SetterStart } from './CourtSix';
import { LineupEditor } from './LineupEditor';
import type { Candidate } from './six';
import { TheirTactics } from './TheirTactics';
import { useSetBreak } from './useSetBreak';

const TABS = [
  { id: 'break', label: 'Set break' },
  { id: 'quick', label: 'Quick' },
  { id: 'detail', label: 'Detail' },
  { id: 'lineup', label: 'Lineup' },
] as const;
type Tab = (typeof TABS)[number]['id'];
const button =
  'min-h-11 rounded-lg border px-3 font-display text-sm font-bold uppercase tracking-label whitespace-nowrap';
const SIDES = [
  { side: 'own', label: 'Us', on: 'border-primary bg-primary text-background', off: 'border-line text-primary' },
  {
    side: 'opponent',
    label: 'Them',
    on: 'border-secondary bg-secondary text-background',
    off: 'border-line text-secondary',
  },
] as const;

export type SetBreakProps = PreparationSaves & {
  state: GameState;
  initial?: PreparedDraft;
  onSaveOpponentRoster: (players: OpponentRosterPlayer[]) => boolean;
  onRoster: () => void;
  onStart: () => void;
  report: Pick<ComponentProps<typeof ReportView>, 'onExport' | 'onReset' | 'resetDisabled'>;
};

/** IDS-213: from the end of a set to the first serve of the next one. Everything is one tap away, in any order. */
export function SetBreak({ state, initial, onSaveOpponentRoster, onRoster, onStart, report, ...saves }: SetBreakProps) {
  const lineups = useSetBreak(state, initial, saves);
  const [tab, setTab] = useState<Tab>(initial ? 'lineup' : 'break');
  const finished = state.setHistory.length;
  const last = state.setHistory[finished - 1];
  const [filter, setFilter] = useState<number | null>(finished);
  const [target, setTarget] = useState<DetailTarget>();
  const openDetail: OpenDetail = (next) => {
    setTarget(next);
    setTab('detail');
  };
  const openFinished: OpenDetail = (next) => {
    setFilter(finished); // the numbers she just tapped
    openDetail(next);
  };
  const [tactics, setTactics] = useState<TacticsFilter>({ set: finished, rotation: null });
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  const { side, ready } = lineups;
  const showSet = (set: number | null) => setTactics((current) => ({ ...current, set }));
  const stats = useMemo(
    () => ({
      own: <SetTactics state={state} filter={tactics} onFilter={setTactics} />,
      opponent: <TheirTactics state={state} set={tactics.set} onSet={showSet} />,
    }),
    [state, tactics],
  );
  const addOpponent = (player: Candidate) => {
    if (!state.oppRoster) {
      lineups.remember(player);
      return true;
    }
    const { number, name, role } = player;
    return onSaveOpponentRoster([...state.oppRoster, { id: uid('op'), number, name, role }]);
  };
  const editor = (team: TeamSide) => (
    <LineupEditor
      key={team}
      team={team}
      {...lineups[team]}
      onAdd={team === 'opponent' ? addOpponent : undefined}
      stats={stats[team]}
    />
  );

  return (
    <div data-set-break={tab} className="flex h-full flex-col bg-background text-ink">
      <header className="flex min-h-14 shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-line bg-surface px-2 py-1.5 lg:px-4">
        <h1 ref={heading} tabIndex={-1} className="sr-only">
          {t('Set break')}
        </h1>
        <nav
          aria-label={t('Set break')}
          className="flex w-full flex-wrap gap-1.5 sm:w-auto sm:flex-nowrap lg:flex-1 lg:gap-2"
        >
          {TABS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              data-break-tab={id}
              aria-current={tab === id ? 'page' : undefined}
              onClick={() => {
                setTarget(undefined);
                setTab(id);
              }}
              className={`${button} grow px-2 max-lg:text-xs max-lg:tracking-normal sm:grow-0 ${tab === id ? 'border-primary' : 'border-line'}`}
            >
              {t(label)}
              {id === 'lineup' && ready && ' ✓'}
            </button>
          ))}
        </nav>
        <div className="order-first flex w-full items-baseline justify-center gap-2 font-display font-bold sm:order-none sm:w-auto sm:grow lg:grow-0">
          <span className="text-detail text-primary">{t('US')}</span>
          <span className="text-2xl leading-none tabular-nums lg:text-4xl">
            {state.sets.own} : {state.sets.opponent}
          </span>
          <span className="text-detail text-secondary">{t('THEM')}</span>
          <span className="ml-1 whitespace-nowrap text-mute tabular-nums">
            {t('Set {n}', { n: finished })}, {last.own}:{last.opponent}
          </span>
        </div>
        <div className="contents sm:flex sm:justify-end lg:flex-1">
          <button
            type="button"
            data-start-set
            disabled={!ready}
            onClick={onStart}
            className={`${button} fixed inset-x-2 bottom-safe z-50 min-h-13 border-ink bg-ink text-background sm:max-lg:text-xs sm:max-lg:tracking-normal disabled:hidden sm:static sm:min-h-11 sm:disabled:block sm:disabled:opacity-35`}
          >
            {t('Start set {n}', { n: lineups.set })}
          </button>
        </div>
      </header>
      {tab === 'lineup' ? (
        <>
          <div className="flex shrink-0 gap-2 border-b border-line px-2 py-2 lg:px-4">
            {SIDES.map(({ side: team, label, on, off }) => (
              <button
                key={team}
                type="button"
                data-break-side={team}
                aria-pressed={side === team}
                onClick={() => lineups.setSide(team)}
                className={`${button} ${side === team ? on : off}`}
              >
                {t(label)}
                {lineups[team].confirmed && ' ✓'}
              </button>
            ))}
            {side === 'own' && (
              <button
                type="button"
                data-team-roster
                onClick={onRoster}
                className={`${button} ml-auto flex items-center gap-2 border-line`}
              >
                <Users aria-hidden="true" className="size-4" /> {t('Team Roster')}
              </button>
            )}
          </div>
          <div className={`min-h-0 flex-1 overflow-y-auto ${ready ? 'pb-18 sm:pb-0' : ''}`}>
            {side === 'opponent' && !lineups.scouted ? (
              <SetterStart rotation={lineups.rotation} onPick={lineups.pickRotation} />
            ) : (
              editor(side)
            )}
          </div>
        </>
      ) : (
        <div key={tab} className="min-h-0 flex-1 overflow-y-auto">
          {tab === 'break' && <PauseBlocks kind="setBreak" gameState={state} set={finished} onDetail={openFinished} />}
          {tab === 'quick' && (
            <QuickAnalysisView
              gameState={state}
              setFilter={filter}
              onSetFilter={setFilter}
              live={false}
              onDetail={openDetail}
            />
          )}
          {tab === 'detail' && (
            <ReportView
              gameState={state}
              setFilter={filter}
              onSetFilter={setFilter}
              past={false}
              target={target}
              {...report}
            />
          )}
        </div>
      )}
    </div>
  );
}
