import { Trophy } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { LineupSheet } from './Lineup';
import { LiveMatchEditor } from './LiveMatchEditor';
import { OppLineupSheet } from './OppViews';
import { OpponentSetupFlow } from './OpponentRosterEditor';
import { MatchHomeButton } from './SetupActionBar';
import { defaultLineup } from './court';
import { t } from './i18n';
import { isCurrentOpponentLineup, opponentLineupForCapture } from './opp';
import { usableOpponentLineup } from './opponentRoster';
import { usableLineup } from './roster';
import { willFinishMatch } from './scoring';
import type { GameState, OppLineup, OpponentRosterPlayer, Player, SetLineup, Team, TeamSide } from './types';
import type { useMatchController } from './useMatchController';
import type { MatchView, useMatchResume } from './useMatchResume';

type Resume = ReturnType<typeof useMatchResume>;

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
  handleUndo,
  closeSet,
  saveLineup,
  saveOppLineup,
  saveRoster,
  getSavedState,
  isStorageCurrent,
  rosterCompact,
}: Pick<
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
    handleUndo: () => void;
    closeSet: (winner: TeamSide) => void;
    saveLineup: (lineup: SetLineup, scoutOpp: boolean) => void;
    saveOppLineup: (lineup: OppLineup, opponentRoster?: OpponentRosterPlayer[]) => void;
    isStorageCurrent: () => boolean;
    rosterCompact: boolean;
  }) {
  return (
    <>
      {/* SET END MODAL */}
      <AnimatePresence>
        {view === 'track' && setEndWinner && (
          <div className="fixed inset-0 z-200 flex items-center justify-center p-6 bg-black/80">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-surface border border-line p-7 rounded-2xl w-full max-w-sm text-center space-y-5"
            >
              <div className="flex justify-end">
                <MatchHomeButton onHome={pauseHome} />
              </div>
              <Trophy className={`w-10 h-10 mx-auto ${setEndWinner === 'own' ? 'text-primary' : 'text-secondary'}`} />
              <div>
                <h3 className="font-display text-3xl font-bold uppercase tracking-label-compact">
                  {t('Set {n}', { n: setNum })} · {score.own}:{score.opponent}
                </h3>
                <p
                  className={`font-display text-lg font-bold uppercase tracking-label-wide mt-1 ${setEndWinner === 'own' ? 'text-primary' : 'text-secondary'}`}
                >
                  {setEndWinner === 'own'
                    ? t('We win the set')
                    : t('{name} wins the set', { name: gameState.opponentName || t('Opponent') })}
                </p>
              </div>
              <div className="space-y-2">
                <button
                  data-set-end-confirm
                  onClick={() => closeSet(setEndWinner)}
                  className="w-full h-14 bg-ink text-background font-display font-bold uppercase tracking-display text-lg rounded-lg"
                >
                  {willFinishMatch(gameState.sets, setEndWinner) ? t('Finish match') : t('End set')}
                </button>
                <button
                  onClick={handleUndo}
                  className="w-full h-12 border border-line font-display font-bold uppercase tracking-widest text-sm rounded-lg"
                >
                  {t('Undo last point')}
                </button>
              </div>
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

      {view === 'track' &&
        (showOppLineup || requiredOpponentEditor) &&
        !matchOver &&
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
