import { withOccurrenceKeys } from './shared/ui/listKeys';
import { t } from './i18n';
import { ChevronRight, Play, Settings, Trash2 } from 'lucide-react';
import type { GameState, SavedMatch, SetupDraft } from './types';
import { hasStoredMatch, storedMatchStatus } from './storage';
import { currentSetNumber, scoreForSet } from './scoring';
import { matchIdentity } from './matchIdentity';
import { buttonClass, primaryClass } from './RosterEditor';
import { TopBar } from './SetupTopBar';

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

export function Home({
  state,
  matches,
  onResume,
  onResumeSaved,
  onDelete,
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
    <div className="h-full flex flex-col bg-background text-ink font-sans" data-home>
      <TopBar
        right={
          <button onClick={onSettings} aria-label={t('Settings')} className={buttonClass}>
            <Settings className="w-5 h-5" />
          </button>
        }
      />
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-3xl mx-auto px-5 py-8 lg:py-10 flex flex-col gap-7">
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
                  <div className="font-display text-2xl lg:text-3xl font-bold tracking-label-compact uppercase mt-1 truncate">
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
                className="self-start h-14 px-6 rounded-xl border border-line font-display text-lg font-bold tracking-display uppercase"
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
            <button onClick={onHistory} className={buttonClass}>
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
                    className="flex flex-wrap items-center gap-2 border-t border-line py-2"
                  >
                    <button
                      onClick={() => onOpen(id)}
                      data-recent-open
                      className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-lg px-2 py-1 text-start focus-visible:outline-2 focus-visible:outline-primary"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block text-xs text-mute">
                          {identity.date} · {id === null && <>{t('Current match')} · </>}
                          {t(statusLabel[status])}
                        </span>
                        <span className="block wrap-anywhere font-display text-lg font-bold">
                          <span className="text-primary">{identity.team}</span> <span className="text-mute">vs</span>{' '}
                          <span className="text-secondary">{identity.opponent}</span>
                        </span>
                        {status !== 'prepared' && match.sets && (
                          <span className="block text-sm tabular-nums">
                            {t('Set score')} · {match.sets.own}–{match.sets.opponent}
                          </span>
                        )}
                        {status === 'in-progress' &&
                          match.events?.some(
                            (event) => event.kind === 'point' || (event.kind === 'stat' && !!event.point),
                          ) &&
                          match.sets && <span className="block text-sm tabular-nums">{liveSetScore(match)}</span>}
                      </span>
                      <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-mute" />
                    </button>
                    {status !== 'completed' && (
                      <button
                        type="button"
                        onClick={id === null ? onResume : () => onResumeSaved(id)}
                        disabled={lifecycleBlocked}
                        data-recent-resume
                        aria-label={t('Resume match {match}', { match: identity.title })}
                        className={`${buttonClass} inline-flex items-center gap-2 px-2 sm:px-3`}
                      >
                        <Play aria-hidden="true" className="size-4" />
                        {t('Resume')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDelete(id)}
                      disabled={lifecycleBlocked}
                      data-recent-delete
                      aria-label={t('Delete match {match}', { match: identity.title })}
                      className={`${buttonClass} grid size-11 shrink-0 place-items-center !px-0 text-bad`}
                    >
                      <Trash2 aria-hidden="true" className="size-5" />
                    </button>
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
