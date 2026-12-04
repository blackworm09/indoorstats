import { t } from './i18n';
import { useState } from 'react';
import { ChevronRight, X } from 'lucide-react';
import { GameState } from './types';
import { SavedMatch, Team } from './storage';
import { currentSetNumber, scoreForSet } from './utils';

const dateOf = (iso: string) => { const d = new Date(iso); return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.`; };

function TopBar({ right }: { right?: React.ReactNode }) {
  return (
    <div className="h-16 shrink-0 flex items-center justify-between px-5 lg:px-7 border-b border-line bg-surface">
      <span className="font-display text-xl font-bold tracking-[0.08em]">INDOOR<span className="text-primary">STATS</span></span>
      {right}
    </div>
  );
}

// First screen: resume the running match, or start a new one. Recent matches below.
export function Home({ team, state, running, over, matches, onResume, onNew, onOpen, onTeam }: {
  team: Team; state: GameState; running: boolean; over: boolean; matches: SavedMatch[];
  onResume: () => void; onNew: () => void; onOpen: (id: string | null) => void; onTeam: () => void;
}) {
  const setNum = currentSetNumber(state);
  const sc = scoreForSet(state.events, setNum);
  const rows: { id: string | null; date: string; opp: string; own: number; them: number }[] = [
    ...(over ? [{ id: null, date: state.matchDate, opp: state.opponentName, own: state.sets.own, them: state.sets.opponent }] : []),
    ...matches.filter(m => m.teamId === team.id).map(m => ({ id: m.id, date: m.state.matchDate, opp: m.state.opponentName, own: m.state.sets.own, them: m.state.sets.opponent })),
  ].slice(0, running ? 3 : 5);
  return (
    <div className="h-[100dvh] flex flex-col bg-background text-ink font-sans" data-home>
      <TopBar right={<button onClick={onTeam} data-home-team className="h-11 px-4 rounded-lg border border-line font-display font-bold tracking-[0.08em] uppercase">{team.name || t('Team')} ▾</button>} />
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-3xl mx-auto px-5 py-8 lg:py-10 flex flex-col gap-7">
          {running ? (
            <>
              <div className="rounded-2xl border border-[#3A404A] bg-card p-6 flex flex-col sm:flex-row sm:items-center gap-5" data-resume>
                <div className="flex-1 min-w-0">
                  <div className="font-display text-xs font-bold tracking-[0.14em] uppercase text-mute">{t('Match in progress')}</div>
                  <div className="font-display text-2xl lg:text-3xl font-bold tracking-[0.04em] uppercase mt-1 truncate">{team.name} <span className="text-mute">vs</span> {state.opponentName || t('Opponent')}</div>
                  <div className="flex items-baseline gap-4 mt-1.5">
                    <span className="font-display text-4xl font-bold"><span className="text-primary">{state.sets.own}</span><span className="text-mute"> : </span><span className="text-secondary">{state.sets.opponent}</span></span>
                    <span className="font-display text-base font-bold tracking-[0.08em] uppercase text-mute">{t('Set')} {setNum} · {sc.own}:{sc.opponent}</span>
                  </div>
                </div>
                <button onClick={onResume} data-resume-btn className="h-20 sm:w-64 rounded-xl bg-ink text-[#0D0F12] font-display text-2xl font-bold tracking-[0.12em] uppercase">{t('Resume')}</button>
              </div>
              <button onClick={onNew} data-new-match className="self-start h-14 px-6 rounded-xl border border-line font-display text-lg font-bold tracking-[0.12em] uppercase">{t('New match')}</button>
            </>
          ) : (
            <button onClick={onNew} data-new-match className="h-28 rounded-2xl bg-ink text-[#0D0F12] font-display text-3xl font-bold tracking-[0.12em] uppercase">+ {t('New match')}</button>
          )}
          {rows.length > 0 && (
            <div>
              <div className="font-display text-xs font-bold tracking-[0.14em] uppercase text-mute mb-2">{t('Recent matches')}</div>
              {rows.map(r => (
                <button key={r.id ?? 'current'} onClick={() => onOpen(r.id)} data-recent
                  className="w-full h-16 grid grid-cols-[64px_minmax(0,1fr)_72px_20px] items-center gap-3 px-3 border-t border-line text-left">
                  <span className="font-display text-sm font-bold text-mute">{dateOf(r.date)}</span>
                  <span className="font-display text-lg font-bold tracking-[0.04em] uppercase truncate">{r.opp || t('Opponent')}</span>
                  <span className={`font-display text-2xl font-bold text-right ${r.own > r.them ? 'text-primary' : r.own < r.them ? 'text-secondary' : 'text-mute'}`}>{r.own}–{r.them}</span>
                  <ChevronRight className="w-5 h-5 text-mute" />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// New match: team (last one preselected), opponent optional. Then straight to the lineup.
export function Setup({ teams, teamId, onStart, onClose }: { teams: Team[]; teamId: string; onStart: (teamId: string, opponent: string) => void; onClose: () => void }) {
  const [pick, setPick] = useState(teamId);
  const [opp, setOpp] = useState('');
  return (
    <div className="h-[100dvh] flex flex-col bg-background text-ink font-sans" data-setup>
      <TopBar right={<button onClick={onClose} aria-label="Close" className="w-11 h-11 rounded-lg border border-line flex items-center justify-center"><X className="w-5 h-5" /></button>} />
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-3xl mx-auto px-5 py-8 lg:py-10 flex flex-col gap-7 min-h-full">
          <span className="font-display text-3xl font-bold tracking-[0.06em] uppercase">{t('New match')}</span>
          <div>
            <div className="font-display text-xs font-bold tracking-[0.14em] uppercase text-mute mb-2.5">{t('Team')}</div>
            <div className="flex flex-wrap gap-2">
              {teams.map(x => (
                <button key={x.id} onClick={() => setPick(x.id)} data-setup-team={x.name}
                  className={`h-14 px-6 rounded-xl font-display text-lg font-bold tracking-[0.08em] uppercase ${pick === x.id ? 'border-2 border-primary text-primary' : 'border border-line'}`}>{x.name || t('Team')}</button>
              ))}
            </div>
          </div>
          <div>
            <div className="font-display text-xs font-bold tracking-[0.14em] uppercase text-mute mb-2.5">{t('Opponent')}</div>
            <input value={opp} onChange={e => setOpp(e.target.value)} placeholder={t('Optional')} aria-label={t('Opponent')} data-setup-opp
              className="w-full h-14 rounded-xl bg-card border border-line focus:border-secondary outline-none px-5 font-display text-lg font-bold uppercase tracking-[0.06em]" />
          </div>
          <div className="flex-1" />
          <button onClick={() => onStart(pick, opp.trim())} data-setup-go className="h-16 rounded-xl bg-ink text-[#0D0F12] font-display text-xl font-bold tracking-[0.12em] uppercase">{t('Lineup')}</button>
        </div>
      </div>
    </div>
  );
}
