import { t } from './i18n';
import { useState } from 'react';
import { ChevronRight, Settings, X } from 'lucide-react';
import { GameState, OppLineup, OpponentRosterPlayer, Player, SetLineup } from './types';
import { SavedMatch, Team } from './storage';
import { currentSetNumber, localDate, parseMatchDate, scoreForSet, validMatchDate } from './utils';
import { buttonClass, inputClass, newRosterPlayer, primaryClass, RosterEditor } from './RosterEditor';
import { usableLineup, validateRoster } from './roster';
import { LineupSheet } from './Lineup';
import { defaultLineup } from './court';
import { emptyOpponentDraft, OpponentSetupFlow } from './OpponentRosterEditor';

const dateOf = (iso: string) => { const d = parseMatchDate(iso); return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.`; };

function TopBar({ right }: { right?: React.ReactNode }) {
  return (
    <div className="h-16 shrink-0 flex items-center justify-between px-5 lg:px-7 border-b border-line bg-surface">
      <span className="font-display text-xl font-bold tracking-[0.08em]">INDOOR<span className="text-primary">STATS</span></span>
      {right}
    </div>
  );
}

// First screen: resume the running match, or start a new one. Recent matches below.
export function Home({ state, running, over, matches, onResume, onNew, onOpen, onTeam, onSettings, onHistory }: {
  state: GameState; running: boolean; over: boolean; matches: SavedMatch[];
  onResume: () => void; onNew: () => void; onOpen: (id: string | null) => void;
  onTeam: () => void; onSettings: () => void; onHistory: () => void;
}) {
  const setNum = currentSetNumber(state);
  const sc = scoreForSet(state.events, setNum);
  const rows: { id: string | null; date: string; opp: string; own: number; them: number }[] = [
    ...(over ? [{ id: null, date: state.matchDate, opp: state.opponentName, own: state.sets.own, them: state.sets.opponent }] : []),
    ...matches.map(m => ({ id: m.id, date: m.state.matchDate, opp: m.state.opponentName, own: m.state.sets.own, them: m.state.sets.opponent })),
  ].slice(0, running ? 3 : 5);
  return (
    <div className="h-[100dvh] flex flex-col bg-background text-ink font-sans" data-home>
      <TopBar right={<button onClick={onSettings} aria-label={t('Settings')} className={buttonClass}><Settings className="w-5 h-5" /></button>} />
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-3xl mx-auto px-5 py-8 lg:py-10 flex flex-col gap-7">
          {running ? (
            <>
              <div className="rounded-2xl border border-[#3A404A] bg-card p-6 flex flex-col sm:flex-row sm:items-center gap-5" data-resume>
                <div className="flex-1 min-w-0">
                  <div className="font-display text-xs font-bold tracking-[0.14em] uppercase text-mute">{t('Match in progress')}</div>
                  <div className="font-display text-2xl lg:text-3xl font-bold tracking-[0.04em] uppercase mt-1 truncate">{state.teamName || t('Team')} <span className="text-mute">vs</span> {state.opponentName || t('Opponent')}</div>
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
          <div className="grid gap-3 sm:grid-cols-2">
            <button onClick={onTeam} data-home-team className={buttonClass}>{t('Teams')}</button>
            <button onClick={onHistory} className={buttonClass}>{t('Match history')}</button>
          </div>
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

export function MatchFields({ opponent, date, setOpponent, setDate }: {
  opponent: string; date: string; setOpponent: (value: string) => void; setDate: (value: string) => void;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="grid gap-1">
        <span>{t('Opponent')}</span>
        <input value={opponent} onChange={e => setOpponent(e.target.value)} className={inputClass} data-setup-opp required />
      </label>
      <label className="grid gap-1">
        <span>{t('Match date')}</span>
        <input type="date" value={date} onChange={e => setDate(e.target.value)} className={inputClass} required />
      </label>
    </div>
  );
}

export function Setup({ teams, prepare, onStart, onClose }: {
  teams: Team[];
  prepare: (team: Team, players: Player[], opponent: string, date: string) => GameState;
  onStart: (state: GameState, lineup: SetLineup, opponent?: { roster: OpponentRosterPlayer[]; lineup: OppLineup }) => boolean;
  onClose: () => void;
}) {
  const [step, setStep] = useState(1);
  const [pick, setPick] = useState(teams.find(team => team.isDefault)?.id ?? '');
  const [opp, setOpp] = useState('');
  const [date, setDate] = useState(() => localDate());
  const team = teams.find(x => x.id === pick);
  const [pool, setPool] = useState<Player[]>(() => team?.players ?? []);
  const [selected, setSelected] = useState<string[]>([]);
  const [draftLineup, setDraftLineup] = useState<SetLineup | null>(null);
  const [opponentDraft, setOpponentDraft] = useState(emptyOpponentDraft);
  const [nextTeam, setNextTeam] = useState<Team | null>(null);
  const roster = pool.filter(p => selected.includes(p.id));

  const chooseTeam = (next: Team) => {
    setPick(next.id);
    setPool(next.players);
    setSelected([]);
    setDraftLineup(null);
    setOpponentDraft(emptyOpponentDraft());
    setNextTeam(null);
  };
  const updatePlayer = (player: Player) => setPool(prev => prev.map(p => p.id === player.id ? player : p));
  const addPlayer = () => {
    const player = newRosterPlayer(pool);
    setPool(prev => [...prev, player]);
    setSelected(prev => [...prev, player.id]);
  };
  const toggle = (id: string) => {
    const deselect = selected.includes(id);
    setSelected(prev => deselect ? prev.filter(value => value !== id) : [...prev, id]);
    if (deselect) setDraftLineup(prev => prev && usableLineup(prev, roster.filter(p => p.id !== id)));
  };
  const canLineup = roster.filter(p => p.role !== 'libero').length >= 6;

  if (step === 4 && team && draftLineup) {
    return <OpponentSetupFlow setNum={1} draft={opponentDraft} onChange={setOpponentDraft} onClose={onClose}
      onBack={() => setStep(3)}
      onSave={(players, lineup) => {
        onStart(prepare(team, roster, opp.trim(), date), draftLineup, { roster: players, lineup });
      }} />;
  }

  if (step === 3 && team) {
    const state = prepare(team, roster, opp.trim(), date);
    const initial = draftLineup ? usableLineup(draftLineup, roster) : defaultLineup(state, 1);
    return <LineupSheet players={roster} setNum={1} initial={initial} onClose={onClose}
      onBackToRoster={lineup => { setDraftLineup(lineup); setStep(2); }}
      onSave={(lineup, scoutOpp) => {
        if (!scoutOpp) { onStart(state, lineup); return; }
        setDraftLineup(lineup);
        setStep(4);
      }} />;
  }

  return (
    <div className="h-[100dvh] flex flex-col bg-background text-ink font-sans" data-setup>
      <TopBar right={<button onClick={onClose} aria-label={t('Cancel')} className={buttonClass}><X className="w-5 h-5" /></button>} />
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-4xl mx-auto px-5 py-8 flex flex-col gap-5">
          <h1 className="font-display text-3xl font-bold uppercase">{step}/3 · {t(step === 1 ? 'New match' : 'Match roster')}</h1>
          {step === 1 ? (
            <>
              <fieldset className="space-y-2">
                <legend>{t('Team')}</legend>
                <div className="flex flex-wrap gap-2">
                  {teams.map(x => (
                    <button key={x.id} aria-pressed={pick === x.id} onClick={() => {
                      if (x.id !== pick) selected.length || draftLineup ? setNextTeam(x) : chooseTeam(x);
                    }} data-setup-team={x.name} className={`${buttonClass} ${pick === x.id ? 'border-primary text-primary' : ''}`}>
                      {x.name || t('Team')}
                    </button>
                  ))}
                </div>
              </fieldset>
              <MatchFields opponent={opp} date={date} setOpponent={setOpp} setDate={setDate} />
              <button onClick={() => setStep(2)} disabled={!team || !opp.trim() || !validMatchDate(date)}
                data-setup-go className={primaryClass}>{t('Next')} · {t('Match roster')}</button>
            </>
          ) : (
            <>
              <RosterEditor players={pool} onChange={updatePlayer} onAdd={addPlayer} selected={selected} onToggle={toggle} checkboxList />
              <p aria-hidden={canLineup} className={`text-mute ${canLineup ? 'invisible' : ''}`}>
                {t('Select at least six non-libero players for the lineup.')}
              </p>
              <div className="flex flex-wrap gap-2">
                <button onClick={() => setStep(1)} className={buttonClass}>{t('Back')}</button>
                <button onClick={() => setStep(3)} disabled={!validateRoster(roster).valid || !canLineup}
                  className={primaryClass}>{t('Next')} · {t('Lineup')}</button>
              </div>
            </>
          )}
        </div>
      </div>
      {nextTeam && (
        <div className="fixed inset-0 z-[140] bg-black/80 grid place-items-center p-5">
          <div role="dialog" aria-modal="true" className="bg-card rounded-xl border border-line p-5 space-y-3">
            <p>{t('Changing teams clears the selected roster and lineup.')}</p>
            <div className="flex flex-wrap gap-2">
              <button className={buttonClass} onClick={() => setNextTeam(null)}>{t('Cancel')}</button>
              <button className={primaryClass} onClick={() => chooseTeam(nextTeam)}>{t('Change team')}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
