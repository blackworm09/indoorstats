import { useEffect, useMemo, useRef, useState, type ComponentProps } from 'react';
import { t } from '../../i18n';
import QuickAnalysisView from '../../QuickAnalysisView';
import ReportView from '../../ReportView';
import { SetTactics, type TacticsFilter } from '../../SetTactics';
import { BackButton } from '../../shared/ui/BackButton';
import type { PreparationSaves } from '../../setupContracts';
import type { GameState, OpponentRosterPlayer, PreparedDraft, TeamSide } from '../../types';
import { PauseBlocks } from '../analysis/PauseSheet';
import type { DetailTarget, OpenDetail } from '../detail/detailTarget';
import { button, Lineups, StartButton } from './Lineups';
import { TheirTactics } from './TheirTactics';
import { useSetBreak } from './useSetBreak';
import { useTrail } from './useTrail';

const TABS = [
  { id: 'break', label: 'Set break' },
  { id: 'quick', label: 'Quick' },
  { id: 'detail', label: 'Detail' },
  { id: 'lineup', label: 'Lineup' },
] as const;
type Tab = (typeof TABS)[number]['id'];
type Place = { tab: Tab; side: TeamSide };

export type SetBreakProps = PreparationSaves & {
  state: GameState;
  initial?: PreparedDraft;
  onSaveOpponentRoster: (players: OpponentRosterPlayer[]) => boolean;
  onRoster: () => void;
  onStart: () => void;
  onReopen: () => void; // back into the set that just ended
  report: Pick<ComponentProps<typeof ReportView>, 'onExport' | 'onReset' | 'resetDisabled'>;
};

/** IDS-213: from the end of a set to the first serve of the next one. Everything is one tap away, in any order. */
export function SetBreak({
  state,
  initial,
  onSaveOpponentRoster,
  onRoster,
  onStart,
  onReopen,
  report,
  ...saves
}: SetBreakProps) {
  const lineups = useSetBreak(state, initial, saves);
  const { at, go, back } = useTrail<Place>(
    { tab: initial ? 'lineup' : 'break', side: lineups.startSide },
    (a, b) => a.tab === b.tab && (a.side === b.side || a.tab !== 'lineup'),
  );
  const { tab, side } = at;
  const setTab = (next: Tab) => go({ tab: next, side });
  const goBack = () => {
    setTarget(undefined);
    if (back()) return;
    if (tab === 'break') onReopen();
    else setTab('break');
  };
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
  const { ready } = lineups;
  const showSet = (set: number | null) => setTactics((current) => ({ ...current, set }));
  const stats = useMemo(
    () => ({
      own: <SetTactics state={state} filter={tactics} onFilter={setTactics} />,
      opponent: <TheirTactics state={state} set={tactics.set} onSet={showSet} />,
    }),
    [state, tactics],
  );
  return (
    <div data-set-break={tab} className="flex h-full flex-col bg-background text-ink">
      <header className="flex min-h-14 shrink-0 flex-wrap items-center gap-x-2 gap-y-1.5 border-b border-line bg-surface px-2 py-1.5 lg:px-4">
        <h1 ref={heading} tabIndex={-1} className="sr-only">
          {t('Set break')}
        </h1>
        <nav
          aria-label={t('Set break')}
          className="flex w-full flex-wrap gap-1.5 sm:w-auto sm:max-lg:gap-1 sm:flex-nowrap lg:flex-1 lg:gap-2"
        >
          <BackButton onBack={goBack} />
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
              className={`${button} grow max-lg:text-xs max-sm:px-1 sm:max-lg:px-1.5 max-lg:tracking-normal sm:grow-0 ${tab === id ? 'border-primary' : 'border-line'}`}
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
          <span className="ml-1 whitespace-nowrap text-mute tabular-nums sm:max-lg:text-sm">
            {t('Set {n}', { n: finished })}, {last.own}:{last.opponent}
          </span>
        </div>
        <div className="contents sm:flex sm:justify-end lg:flex-1">
          <StartButton set={lineups.set} ready={ready} onStart={onStart} />
        </div>
      </header>
      {tab === 'lineup' ? (
        <Lineups
          state={state}
          lineups={lineups}
          side={side}
          onSide={(next) => go({ tab: 'lineup', side: next })}
          stats={stats}
          onSaveOpponentRoster={onSaveOpponentRoster}
          onRoster={onRoster}
        />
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
