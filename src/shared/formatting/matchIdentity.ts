import { getLang, t } from '../i18n/i18n';
import type { GameState } from '../../contracts/match';
import { parseMatchDate, validMatchDate } from '../../domain/match/matchDate';

export function matchIdentity(state: GameState, savedTeamName?: string) {
  const date = validMatchDate(state.matchDate)
    ? new Intl.DateTimeFormat(getLang() === 'de' ? 'de-DE' : 'en-GB', { dateStyle: 'medium' }).format(
        parseMatchDate(state.matchDate),
      )
    : t('Date unavailable');
  const team = state.teamName?.trim() || savedTeamName?.trim() || t('Team');
  const opponent = state.opponentName?.trim() || t('Opponent');
  return { date, team, opponent, title: `${team} · ${opponent} · ${date}` };
}
