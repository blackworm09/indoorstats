import { scrollContent } from '../../shared/ui/layoutStyles';
import { neutralInput } from '../../shared/ui/inputStyles';
import { withOccurrenceKeys } from '../../shared/ui/listKeys';
import { matchIdentity } from '../../shared/formatting/matchIdentity';
import QuickAnalysisView from './QuickAnalysisView';
import ReportView from './ReportView';
import type { DetailTarget, OpenDetail } from '../detail/detailTarget';
import { t } from '../../shared/i18n/i18n';
import { storedMatchStatus } from '../../domain/match/matchStatus';
import type { GameState } from '../../contracts/match';
import type { useMatchLifecycle } from '../../application/match/useMatchLifecycle';
import type { useMatchResume } from '../../application/resume/useMatchResume';

type Resume = ReturnType<typeof useMatchResume>;

export function MatchAnalysis({
  gameState,
  viewedState,
  matches,
  matchExists,
  reportMatchId,
  selectReportMatch,
  analysisMode,
  analysisSet,
  setAnalysisSet,
  betweenSets,
  lifecycleBlocked,
  handleExport,
  deleteMatch,
  newMatch,
  showDetail,
  detailTarget,
}: Pick<
  Resume,
  'reportMatchId' | 'selectReportMatch' | 'analysisMode' | 'analysisSet' | 'setAnalysisSet' | 'betweenSets' | 'newMatch'
> &
  Pick<ReturnType<typeof useMatchLifecycle>, 'matches' | 'matchExists' | 'lifecycleBlocked'> & {
    gameState: GameState;
    viewedState: GameState;
    handleExport: (state: GameState) => void;
    deleteMatch: (id: string) => void;
    showDetail: OpenDetail;
    detailTarget?: DetailTarget;
  }) {
  const reportSelector =
    matches.length > 0 ? (
      <select
        value={reportMatchId ?? ''}
        onChange={(e) => selectReportMatch(e.target.value || null)}
        aria-label={t('Match')}
        className={`${neutralInput} max-w-full font-display font-bold uppercase tracking-label text-sm`}
      >
        <option value="" disabled={!matchExists || storedMatchStatus(gameState) === 'prepared'}>
          {t('This match')}
          {matchExists &&
            storedMatchStatus(gameState) !== 'prepared' &&
            ` · ${gameState.sets.own}–${gameState.sets.opponent}`}
        </option>
        {withOccurrenceKeys(matches, (match) => JSON.stringify([match.id, match.savedAt, match.teamId])).map(
          ({ key, item: match }) => (
            <option key={key} value={match.id} disabled={storedMatchStatus(match.state) === 'prepared'}>
              {matchIdentity(match.state, match.teamName).title}
              {storedMatchStatus(match.state) !== 'prepared' &&
                match.state.sets &&
                ` · ${match.state.sets.own}–${match.state.sets.opponent}`}
            </option>
          ),
        )}
      </select>
    ) : null;
  return (
    <div className="min-h-0 flex-1 flex flex-col bg-background">
      {viewedState.endedEarly && <p className="text-center text-sm text-mute">{t('Ended early')}</p>}
      <div key={analysisMode} className={scrollContent}>
        {analysisMode === 'quick' ? (
          <QuickAnalysisView
            gameState={viewedState}
            setFilter={analysisSet}
            onSetFilter={setAnalysisSet}
            selector={reportSelector}
            live={!reportMatchId && !betweenSets && storedMatchStatus(viewedState) !== 'completed'}
            onDetail={showDetail}
          />
        ) : (
          <ReportView
            gameState={viewedState}
            setFilter={analysisSet}
            onSetFilter={setAnalysisSet}
            onExport={() => handleExport(viewedState)}
            onReset={reportMatchId ? () => deleteMatch(reportMatchId) : newMatch}
            resetDisabled={lifecycleBlocked}
            past={!!reportMatchId}
            selector={reportSelector}
            target={detailTarget}
          />
        )}
      </div>
    </div>
  );
}
