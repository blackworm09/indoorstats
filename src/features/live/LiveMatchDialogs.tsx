import { useRosterDialogFocus } from '../../shared/ui/rosterDialogFocus';
import { confirmBackdropClass, compactDialog } from '../../shared/ui/overlayStyles';
import { largePrimary, buttonClass } from '../../shared/ui/buttonStyles';
import { AnimatePresence, motion } from 'motion/react';
import { LineupSheet } from '../lineup/Lineup';
import { LiveMatchEditor } from '../roster/LiveMatchEditor';
import { OppLineupSheet } from '../lineup/OppViews';
import { OpponentSetupFlow } from '../roster/OpponentRosterEditor';
import { ActionRow, MatchHomeButton } from '../../shared/ui/SetupActionBar';
import { defaultLineup } from '../../domain/lineup/court';
import { t } from '../../shared/i18n/i18n';
import { matchIdentity } from '../../shared/formatting/matchIdentity';
import { isCurrentOpponentLineup, opponentLineupForCapture } from '../../domain/lineup/opponentCourt';
import { usableOpponentLineup } from '../../domain/roster/opponentRoster';
import { usableLineup } from '../../domain/roster/roster';
import { willFinishMatch } from '../../domain/match/scoring';
import type { GameState } from '../../contracts/match';
import type { OppLineup, OpponentRosterPlayer, Player, SetLineup, Team, TeamSide } from '../../contracts/lineup';
import type { useMatchController } from '../../application/match/useMatchController';
import type { MatchView, useMatchResume } from '../../application/resume/useMatchResume';

type Resume = ReturnType<typeof useMatchResume>;

function winnerLabel(winner: TeamSide, opponentName?: string) {
  return winner === 'own' ? t('We win the set') : t('{name} wins the set', { name: opponentName || t('Opponent') });
}
type LiveMatchDialogProps = Pick<
  Resume,
  | 'showLineup'
  | 'setShowLineup'
  | 'showOppLineup'
  | 'setShowOppLineup'
  | 'showConfig'
  | 'restoredLive'
  | 'opponentDraft'
  | 'setOpponentDraft'
  | 'protectedRosterVisit'
  | 'pauseHome'
  | 'pauseLive'
  | 'closeRoster'
> &
  Pick<ReturnType<typeof useMatchController>, 'saveRoster' | 'getSavedState'> & {
    view: MatchView;
    gameState: GameState;
    roster: Player[];
    matchTeam: Team | undefined;
    score: { own: number; opponent: number };
    setNum: number;
    setEndWinner: TeamSide | null;
    matchOver: boolean;
    requiredOpponentEditor: boolean;
    needsOpponentLineup: boolean;
    matchRosterAvailable: boolean;
    reopenPoint: () => void;
    closeSet: (winner: TeamSide) => void;
    saveLineup: (lineup: SetLineup, scoutOpp: boolean) => void;
    saveOppLineup: (lineup: OppLineup, opponentRoster?: OpponentRosterPlayer[]) => void;
    isStorageCurrent: () => boolean;
    rosterCompact: boolean;
  };

function TeamScore({ gameState, matchTeam, score }: Pick<LiveMatchDialogProps, 'gameState' | 'matchTeam' | 'score'>) {
  const { team, opponent } = matchIdentity(gameState, matchTeam?.name);
  return (
    <div className="grid grid-cols-centered-header items-center gap-2 font-display font-bold text-lg leading-tight">
      <span className="text-primary">{team}</span>
      <strong className="text-5xl tabular-nums">
        {score.own}
        <span className="text-mute">:</span>
        {score.opponent}
      </strong>
      <span className="text-secondary">{opponent}</span>
    </div>
  );
}

function SetResult({
  gameState,
  matchTeam,
  score,
  setNum,
  setEndWinner,
  final,
}: Pick<LiveMatchDialogProps, 'gameState' | 'matchTeam' | 'score' | 'setNum'> & {
  setEndWinner: TeamSide;
  final: boolean;
}) {
  const sets = { ...gameState.sets, [setEndWinner]: gameState.sets[setEndWinner] + 1 };
  const result = final ? sets : score;
  return (
    <>
      <div className="space-y-2">
        <h3 id="set-result" className="font-display text-2xl font-bold uppercase tracking-label-wide">
          {final ? t('Match end') : t('Set {n}', { n: setNum })}
        </h3>
        <TeamScore gameState={gameState} matchTeam={matchTeam} score={result} />
        <p className="sr-only">{winnerLabel(setEndWinner, gameState.opponentName)}</p>
        {!final && (
          <p className="text-base text-mute tabular-nums">
            {t('Set score')} {sets.own}:{sets.opponent}
          </p>
        )}
      </div>
      <ol className="flex justify-center font-display text-lg font-semibold tabular-nums">
        {[...gameState.setHistory, score].map(({ own, opponent }, index) => (
          <li key={`set-${index + 1}-${own}:${opponent}`} className="w-16 text-mute">
            <span className="block text-sm mb-1">S{index + 1}</span>
            <span className={own > opponent ? 'font-bold text-primary' : 'text-ink'}>{own}</span>:
            <span className={opponent > own ? 'font-bold text-secondary' : 'text-ink'}>{opponent}</span>
          </li>
        ))}
      </ol>
    </>
  );
}

export function LiveMatchDialogs({
  view,
  gameState,
  roster,
  matchTeam,
  score,
  setNum,
  setEndWinner,
  matchOver,
  showLineup,
  setShowLineup,
  showOppLineup,
  setShowOppLineup,
  requiredOpponentEditor,
  showConfig,
  needsOpponentLineup,
  matchRosterAvailable,
  restoredLive,
  opponentDraft,
  setOpponentDraft,
  protectedRosterVisit,
  pauseHome,
  pauseLive,
  closeRoster,
  reopenPoint,
  closeSet,
  saveLineup,
  saveOppLineup,
  saveRoster,
  getSavedState,
  isStorageCurrent,
  rosterCompact,
}: LiveMatchDialogProps) {
  const ending = view === 'track' && setEndWinner;
  const showOpponent = view === 'track' && (showOppLineup || requiredOpponentEditor) && !matchOver;
  const endDialog = useRosterDialogFocus(!!ending);
  const opponentDialog = useRosterDialogFocus(showOpponent && gameState.oppRoster?.length !== 0);
  const final = !!ending && willFinishMatch(gameState.sets, ending);
  return (
    <>
      {/* SET END MODAL */}
      <AnimatePresence>
        {ending && (
          <div className={confirmBackdropClass}>
            <motion.div
              ref={endDialog}
              tabIndex={-1}
              role="dialog"
              aria-modal="true"
              aria-labelledby="set-result"
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className={`${compactDialog} max-[360px]:px-2 text-center space-y-5`}
            >
              <div className="flex justify-start">
                <MatchHomeButton onHome={pauseHome} />
              </div>
              <SetResult
                gameState={gameState}
                matchTeam={matchTeam}
                score={score}
                setNum={setNum}
                setEndWinner={setEndWinner}
                final={final}
              />
              <ActionRow
                secondary={
                  <button onClick={reopenPoint} className={`${buttonClass} w-full`}>
                    {t('Reopen set')}
                  </button>
                }
              >
                <button
                  data-set-end-confirm
                  onClick={() => closeSet(setEndWinner)}
                  className={`${largePrimary} w-full`}
                >
                  {final ? t('Finish match') : t('End set')}
                </button>
              </ActionRow>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* LINEUP SHEET */}
      <AnimatePresence>
        {view === 'track' && showLineup && !matchOver && (
          <LineupSheet
            key={`lineup-${setNum}`}
            players={roster}
            setNum={setNum}
            initial={
              restoredLive?.editor?.kind === 'own'
                ? restoredLive.editor.draft.lineup
                : gameState.lineups[setNum]
                  ? usableLineup(gameState.lineups[setNum], roster)
                  : defaultLineup(gameState, setNum)
            }
            initialEditor={restoredLive?.editor?.kind === 'own' ? restoredLive.editor.draft.editor : undefined}
            onPause={(draft) => pauseLive({ kind: 'own', draft })}
            requiredOpponent={needsOpponentLineup}
            onSave={saveLineup}
            onClose={() => setShowLineup(false)}
          />
        )}
      </AnimatePresence>

      {showOpponent &&
        (gameState.oppRoster?.length === 0 ? (
          <OpponentSetupFlow
            key={setNum}
            setNum={setNum}
            current={isCurrentOpponentLineup(gameState, setNum)}
            opponentName={gameState.opponentName}
            draft={opponentDraft}
            onChange={setOpponentDraft}
            initial={restoredLive?.editor?.kind === 'opponent-setup' ? restoredLive.editor : undefined}
            onPause={pauseLive}
            onSave={(roster, lineup) => saveOppLineup(lineup, roster)}
            onClose={() => setShowOppLineup(false)}
          />
        ) : (
          <div
            ref={opponentDialog}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={t('Opponent starting lineup')}
          >
            <OppLineupSheet
              key={setNum}
              setNum={setNum}
              roster={gameState.oppRoster}
              current={isCurrentOpponentLineup(gameState, setNum)}
              initial={
                gameState.oppRoster
                  ? usableOpponentLineup(opponentLineupForCapture(gameState, setNum), gameState.oppRoster)
                  : opponentLineupForCapture(gameState, setNum)
              }
              editor={restoredLive?.editor?.kind === 'opponent' ? restoredLive.editor.draft : undefined}
              onPause={(draft) => pauseLive({ kind: 'opponent', draft })}
              onSave={saveOppLineup}
              onClose={() => setShowOppLineup(false)}
            />
          </div>
        ))}

      {matchRosterAvailable && showConfig && (
        <LiveMatchEditor
          state={gameState}
          teamPlayers={matchTeam?.players ?? []}
          teamName={matchTeam?.name}
          initialDraft={restoredLive?.editor?.kind === 'roster' ? restoredLive.editor.draft : undefined}
          readOnly={protectedRosterVisit}
          compact={rosterCompact}
          rosterOnly
          keepOpenUntilSaved
          getSavedState={getSavedState}
          isStorageCurrent={isStorageCurrent}
          onSave={saveRoster}
          onClose={closeRoster}
        />
      )}
    </>
  );
}
