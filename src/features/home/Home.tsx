import { screen, scrollContent, contentPadding } from '../../shared/ui/layoutStyles';
import { buttonClass, primaryClass, tightButton, iconButton, largeButton } from '../../shared/ui/buttonStyles';
import { withOccurrenceKeys } from '../../shared/ui/listKeys';
import { t } from '../../shared/i18n/i18n';
import { ChevronRight, Ellipsis, Play, Settings, Square, Trash2 } from 'lucide-react';
import { useId, useLayoutEffect, useRef, useState } from 'react';
import type { GameState, SavedMatch } from '../../contracts/match';
import type { SetupDraft } from '../../contracts/resume';
import { hasStoredMatch, storedMatchStatus } from '../../domain/match/matchStatus';
import { currentSetNumber, scoreForSet } from '../../domain/match/scoring';
import { matchIdentity } from '../../shared/formatting/matchIdentity';
import { TopBar } from '../setup/SetupTopBar';

const statusLabel = { prepared: 'Prepared match', 'in-progress': 'Match in progress', completed: 'Completed match' };

function homeMatchStatus(state: GameState) {
  const status = storedMatchStatus(state);
  return status === 'prepared' &&
    (state.pending || Object.values(state.lineups ?? {}).some((lineup) => lineup.firstServe))
    ? 'in-progress'
    : status;
}

function liveSetScore(state: GameState) {
  const set = currentSetNumber({ ...state, setHistory: state.setHistory ?? [] });
  const score = scoreForSet(state.events, set);
  return `${t('Set {n}', { n: set })} · ${score.own}:${score.opponent}`;
}

function RecentScore({ match, status }: { match: GameState; status: ReturnType<typeof homeMatchStatus> }) {
  if (status === 'prepared' || !match.sets) return null;
  const hasPoints = match.events?.some((event) => event.kind === 'point' || (event.kind === 'stat' && !!event.point));
  return (
    <>
      <span className="block text-sm tabular-nums">
        {t('Set score')} · {match.sets.own}–{match.sets.opponent}
      </span>
      {status === 'in-progress' && hasPoints && (
        <span className="block text-sm tabular-nums">{liveSetScore(match)}</span>
      )}
    </>
  );
}

function MatchOptions({
  title,
  disabled,
  onEnd,
  onDelete,
}: {
  title: string;
  disabled: boolean;
  onEnd?: () => void;
  onDelete: () => void;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!open) return;
    const reveal = () => {
      const menu = panel.current!;
      const button = trigger.current!;
      const freeSpace = document.documentElement.clientWidth - button.getBoundingClientRect().right;
      // Leave 8px each for the gap and the viewport edge.
      menu.parentElement!.toggleAttribute('data-side', freeSpace >= menu.offsetWidth + 16);
      menu.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    };
    const outside = (event: MouseEvent) => {
      if (event.composedPath().includes(trigger.current!) || event.composedPath().includes(panel.current!)) return;
      setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      trigger.current?.focus();
    };
    reveal();
    window.addEventListener('resize', reveal);
    document.addEventListener('click', outside, true);
    document.addEventListener('keydown', escape);
    return () => {
      window.removeEventListener('resize', reveal);
      document.removeEventListener('click', outside, true);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);
  function choose(action: () => void) {
    trigger.current?.focus();
    setOpen(false);
    action();
  }
  const label = `${t('Match options')} · ${title}`;
  const item = `${tightButton} flex w-full items-center gap-3 border-transparent px-3 text-start hover:bg-card focus-visible:outline-primary`;
  return (
    <>
      <button
        type="button"
        data-match-options
        aria-label={label}
        ref={trigger}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className={iconButton}
      >
        <Ellipsis aria-hidden="true" />
      </button>
      <div hidden={!open} className="match-options-slot basis-full">
        <div
          id={id}
          ref={panel}
          role="group"
          aria-label={label}
          className="match-options ml-auto w-max max-w-full rounded-control bg-surface text-ink outline outline-line-strong -outline-offset-1 sm:shadow-xl"
        >
          {onEnd && (
            <button type="button" disabled={disabled} data-end-match className={item} onClick={() => choose(onEnd)}>
              <Square aria-hidden="true" className="size-4 shrink-0" />
              {t('End match early')}
            </button>
          )}
          <button
            type="button"
            disabled={disabled}
            data-recent-delete
            aria-label={t('Delete match {match}', { match: title })}
            className={`${item} text-bad`}
            onClick={() => choose(onDelete)}
          >
            <Trash2 aria-hidden="true" className="size-4 shrink-0" />
            {t('Delete match')}
          </button>
        </div>
      </div>
    </>
  );
}

export function Home({
  state,
  matches,
  onResume,
  onResumeSaved,
  onDelete,
  onEnd,
  lifecycleBlocked,
  onNew,
  onOpen,
  onTeam,
  onSettings,
  onHistory,
  creation,
  onResumeCreation,
  onDeleteCreation,
}: {
  state: GameState;
  matches: SavedMatch[];
  onResume: () => void;
  onNew: () => void;
  onOpen: (id: string | null) => void;
  onResumeSaved: (id: string) => void;
  onEnd?: (id: string | null) => void;
  onDelete: (id: string | null) => void;
  lifecycleBlocked: boolean;
  onTeam: () => void;
  onSettings: () => void;
  onHistory: () => void;
  creation?: SetupDraft | null;
  onResumeCreation?: () => void;
  onDeleteCreation?: () => void;
}) {
  const setNum = currentSetNumber(state);
  const sc = scoreForSet(state.events, setNum);
  const currentStatus = homeMatchStatus(state);
  const hasCurrent = hasStoredMatch(state);
  // IDS-146 A3: a set break is part of the same resumable match.
  const canResumeCurrent = hasCurrent && currentStatus !== 'completed';
  const recent = matches.filter((match) => match.id !== state.matchId).slice(0, canResumeCurrent ? 3 : 5);
  const rows = [
    ...(hasCurrent ? [{ key: 'active', id: null, state, status: currentStatus, identity: matchIdentity(state) }] : []),
    ...withOccurrenceKeys(recent, (match) => JSON.stringify([match.id, match.savedAt, match.teamId])).map(
      ({ key, item: match }) => ({
        key,
        id: match.id,
        state: match.state,
        status: homeMatchStatus(match.state),
        identity: matchIdentity(match.state, match.teamName),
      }),
    ),
  ];
  return (
    <div className={screen} data-home>
      <TopBar
        right={
          <button onClick={onSettings} aria-label={t('Settings')} className={buttonClass}>
            <Settings className="w-5 h-5" />
          </button>
        }
      />
      <div className={scrollContent}>
        <div className={`${contentPadding} max-w-3xl mx-auto flex flex-col gap-4`}>
          {canResumeCurrent ? (
            <>
              <div
                className="rounded-2xl border border-line-strong bg-card p-6 flex flex-col sm:flex-row sm:items-center gap-5"
                data-resume
              >
                <div className="flex-1 min-w-0">
                  <div className="font-display text-xs font-bold tracking-display-wide uppercase text-mute">
                    {t(statusLabel[currentStatus])}
                  </div>
                  <div className="font-display text-2xl lg:text-3xl font-bold tracking-label-compact uppercase mt-1 wrap-anywhere">
                    {state.teamName || t('Team')} <span className="text-mute">vs</span>{' '}
                    {state.opponentName || t('Opponent')}
                  </div>
                  {currentStatus !== 'prepared' && (
                    <div className="flex items-baseline gap-4 mt-1.5">
                      <span className="font-display text-4xl font-bold">
                        <span className="text-primary">{state.sets.own}</span>
                        <span className="text-mute"> : </span>
                        <span className="text-secondary">{state.sets.opponent}</span>
                      </span>
                      <span className="font-display text-base font-bold tracking-label-wide uppercase text-mute">
                        {t('Set')} {setNum} · {sc.own}:{sc.opponent}
                      </span>
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={onResume}
                  disabled={lifecycleBlocked}
                  data-resume-btn
                  className="h-20 sm:w-64 rounded-xl bg-ink text-background font-display text-2xl font-bold tracking-display uppercase disabled:opacity-40"
                >
                  {t('Resume')}
                </button>
              </div>
              <button
                onClick={onNew}
                disabled={lifecycleBlocked || !!creation}
                data-new-match
                className={`${largeButton} self-start text-lg tracking-display`}
              >
                {t('New match')}
              </button>
            </>
          ) : (
            <button
              onClick={onNew}
              disabled={lifecycleBlocked || !!creation}
              data-new-match
              className="h-28 rounded-2xl bg-ink text-background font-display text-3xl font-bold tracking-display uppercase"
            >
              + {t('New match')}
            </button>
          )}
          {creation && (
            <section data-creation-draft className="rounded-xl border border-line bg-card p-4">
              <h2 className="font-display text-xl font-bold">{t('Unfinished match setup')}</h2>
              <p className="break-words text-sm text-mute">
                {creation.manualOpponent ?? (creation.newOpponentName || t('Match details'))}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button onClick={onResumeCreation} disabled={lifecycleBlocked} className={primaryClass}>
                  {t('Resume setup')}
                </button>
                <button onClick={onDeleteCreation} disabled={lifecycleBlocked} className={buttonClass}>
                  {t('Delete setup draft')}
                </button>
              </div>
            </section>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <button onClick={onTeam} data-home-team className={buttonClass}>
              {t('Teams')}
            </button>
            <button
              onClick={onHistory}
              disabled={
                storedMatchStatus(state) === 'prepared' &&
                !matches.some((item) => storedMatchStatus(item.state) !== 'prepared')
              }
              className={buttonClass}
            >
              {t('Match history')}
            </button>
          </div>
          {rows.length > 0 && (
            <div>
              <div className="font-display text-xs font-bold tracking-display-wide uppercase text-mute mb-2">
                {t('Recent matches')}
              </div>
              <ul>
                {rows.map(({ key, id, state: match, status, identity }) => (
                  <li
                    key={key}
                    data-recent
                    data-current={id === null || undefined}
                    className="relative flex flex-wrap items-center gap-2 border-t border-line py-2"
                  >
                    <button
                      disabled={storedMatchStatus(match) === 'prepared'}
                      onClick={() => onOpen(id)}
                      data-recent-open
                      className="flex min-h-control min-w-0 flex-1 items-center gap-3 rounded-control px-2 py-1 text-start focus-visible:outline-2 focus-visible:outline-primary"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block text-xs text-mute">
                          {identity.date} · {id === null && <>{t('Current match')} · </>}
                          {match.endedEarly ? t('Ended early') : t(statusLabel[status])}
                        </span>
                        <span className="block wrap-anywhere font-display text-lg font-bold">
                          <span className="text-primary">{identity.team}</span> <span className="text-mute">vs</span>{' '}
                          <span className="text-secondary">{identity.opponent}</span>
                        </span>
                        <RecentScore match={match} status={status} />
                      </span>
                      {storedMatchStatus(match) !== 'prepared' && (
                        <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-mute" />
                      )}
                    </button>
                    <div className="contents">
                      {status !== 'completed' && (
                        <button
                          type="button"
                          onClick={id === null ? onResume : () => onResumeSaved(id)}
                          disabled={lifecycleBlocked}
                          data-recent-resume
                          aria-label={t('Resume match {match}', { match: identity.title })}
                          className={`${tightButton} inline-flex items-center gap-2 px-2 sm:px-3`}
                        >
                          <Play aria-hidden="true" className="size-4" />
                          {t('Resume')}
                        </button>
                      )}
                      <MatchOptions
                        title={identity.title}
                        disabled={lifecycleBlocked}
                        onEnd={onEnd && storedMatchStatus(match) === 'in-progress' ? () => onEnd(id) : undefined}
                        onDelete={() => onDelete(id)}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
