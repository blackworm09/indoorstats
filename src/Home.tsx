import { t } from './i18n';
import { useState } from 'react';
import { ChevronRight, Settings, X } from 'lucide-react';
import { GameState, OppLineup, OpponentRosterPlayer, Player, SetLineup } from './types';
import { SavedMatch, Team } from './storage';
import { currentSetNumber, localDate, parseMatchDate, scoreForSet, validMatchDate } from './utils';
import { buttonClass, inputClass, primaryClass, RosterEditor } from './RosterEditor';
import { usableLineup, validateRoster } from './roster';
import { LineupSheet } from './Lineup';
import { defaultLineup } from './court';
import { newMatchOpponentDraft, OpponentSetupFlow } from './OpponentRosterEditor';
import { useRosterDialogFocus } from './rosterDialogFocus';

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

export function MatchFields({ opponent, date, setOpponent, setDate, hideOpponent = false }: {
  opponent: string; date: string; setOpponent: (value: string) => void; setDate: (value: string) => void;
  hideOpponent?: boolean;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {!hideOpponent && <label className="grid gap-1">
        <span>{t('Opponent')}</span>
        <input value={opponent} onChange={e => setOpponent(e.target.value)} className={inputClass} data-setup-opp required />
      </label>}
      <label className="grid gap-1">
        <span>{t('Match date')}</span>
        <input type="date" value={date} onChange={e => setDate(e.target.value)} className={inputClass} required />
      </label>
    </div>
  );
}

function teamChoiceLabel(team: Team, choices: Team[]) {
  const name = team.name || t('Team');
  const namesakes = choices.filter(option => (option.name || t('Team')) === name);
  return namesakes.length > 1 ? `${name} (${namesakes.indexOf(team) + 1})` : name;
}

export function Setup({ teams, prepare, renameTeam, onStart, onClose }: {
  teams: Team[];
  prepare: (team: Team, players: Player[], opponent: string, date: string) => GameState;
  renameTeam: (team: Team, name: string) => boolean;
  onStart: (state: GameState, lineup: SetLineup, opponent?: { roster: OpponentRosterPlayer[]; lineup: OppLineup }) => boolean;
  onClose: () => void;
}) {
  const [step, setStep] = useState(1);
  const [pick, setPick] = useState(teams.find(team => team.isDefault)?.id ?? '');
  const [opponentId, setOpponentId] = useState('');
  const [manualOpponent, setManualOpponent] = useState('');
  const [acceptedManualOpponent, setAcceptedManualOpponent] = useState('');
  const [scouting, setScouting] = useState(false);
  const [date, setDate] = useState(() => localDate());
  const team = teams.find(x => x.id === pick);
  const opponentChoices = teams.filter(x => x.id !== pick);
  const opponentTeam = opponentChoices.find(x => x.id === opponentId);
  const opponentName = (opponentTeam ? opponentTeam.name : manualOpponent).trim();
  const teamName = team?.name || t('Team');
  const total = scouting ? 5 : 3;
  const [pool, setPool] = useState<Player[]>(() => team?.players ?? []);
  const [selected, setSelected] = useState<string[]>([]);
  const [draftLineup, setDraftLineup] = useState<SetLineup | null>(null);
  const [opponentDraft, setOpponentDraft] = useState(() => newMatchOpponentDraft());
  const [opponentDirty, setOpponentDirty] = useState(false);
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<{ message: string; label: string; apply: () => void } | null>(null);
  const confirmDialog = useRosterDialogFocus(confirmation !== null);
  const roster = pool.filter(p => selected.includes(p.id));
  const ownDirty = !!team && (pool !== team.players || selected.length > 0 || !!draftLineup);

  function guardChange(dirty: boolean, message: string, label: string, apply: () => void) {
    if (dirty) setConfirmation({ message, label, apply });
    else apply();
  }

  function resetOpponent(next?: Team) {
    setOpponentDraft(newMatchOpponentDraft(next?.players));
    setOpponentDirty(false);
  }

  function chooseTeam(next: Team) {
    const sameAsOpponent = next.id === opponentId;
    guardChange(ownDirty || nameDraft !== null || (sameAsOpponent && opponentDirty),
      sameAsOpponent ? 'Changing teams clears the own roster and lineup and removes this opponent.'
        : 'Changing teams clears the selected roster and lineup.', 'Change team', () => {
        setPick(next.id);
        setPool(next.players);
        setSelected([]);
        setDraftLineup(null);
        setNameDraft(null);
        setNameError(null);
        if (sameAsOpponent) {
          setOpponentId('');
          resetOpponent();
        }
      });
  }

  function goToRoster() {
    const editedManualName = !opponentTeam && acceptedManualOpponent !== opponentName;
    guardChange(editedManualName && opponentDirty, 'Changing the opponent clears the opponent roster and lineup.', 'Change opponent', () => {
      if (editedManualName) {
        setAcceptedManualOpponent(opponentName);
        resetOpponent();
      }
      setStep(2);
    });
  }

  function requestClose() {
    guardChange(ownDirty || opponentDirty || nameDraft !== null, 'Discard the match setup?', 'Discard', onClose);
  }

  function saveName(value: string) {
    if (!team || nameDraft === null) return;
    const name = value.trim();
    if (!name) {
      setNameError('Enter a team name.');
      return;
    }
    if (name !== team.name && !renameTeam(team, name)) {
      setNameError('Changes could not be saved on this device. Check available storage or reload if another tab changed the data.');
      return;
    }
    setNameDraft(null);
    setNameError(null);
  }

  const updatePlayer = (player: Player) => setPool(prev => prev.map(p => p.id === player.id ? player : p));
  const addPlayer = (player: Player) => {
    setPool(prev => [...prev, player]);
    setSelected(prev => [...prev, player.id]);
  };
  const toggle = (id: string) => {
    const deselect = selected.includes(id);
    setSelected(prev => deselect ? prev.filter(value => value !== id) : [...prev, id]);
    if (deselect) setDraftLineup(prev => prev && usableLineup(prev, roster.filter(p => p.id !== id)));
  };
  const canLineup = roster.filter(p => p.role !== 'libero').length >= 6;

  let screen;
  if (step === 4 && team && draftLineup) {
    screen = <OpponentSetupFlow setNum={1} draft={opponentDraft} opponentName={opponentName} onClose={requestClose}
      onChange={draft => { setOpponentDraft(draft); setOpponentDirty(true); }}
      onBack={() => setStep(3)}
      onSave={(players, lineup) => {
        onStart(prepare(team, roster, opponentName, date), draftLineup, { roster: players, lineup });
      }} />;
  } else if (step === 3 && team) {
    const state = prepare(team, roster, opponentName, date);
    const initial = draftLineup ? usableLineup(draftLineup, roster) : defaultLineup(state, 1);
    screen = <LineupSheet players={roster} setNum={1} initial={initial} onClose={requestClose}
      setup={{ teamName, total, nextOpponent: scouting ? opponentName : undefined }}
      onBackToRoster={lineup => { setDraftLineup(lineup); setStep(2); }}
      onSave={(lineup, scoutOpp) => {
        if (!scoutOpp) { onStart(state, lineup); return; }
        setDraftLineup(lineup);
        setStep(4);
      }} />;
  } else screen = (
    <div className="h-[100dvh] flex flex-col bg-background text-ink font-sans" data-setup>
      <TopBar right={<button onClick={requestClose} aria-label={t('Cancel')} className={buttonClass}><X className="w-5 h-5" /></button>} />
      <header className="shrink-0 border-b border-line bg-background">
        <div className="max-w-4xl mx-auto px-5 py-3 space-y-2">
          <h1 className="font-display text-3xl font-bold uppercase">{step}/{total} · {t(step === 1 ? 'New match' : 'Match roster')}</h1>
          {step === 2 && team && <>
            <input aria-label={t('Team name')} value={nameDraft ?? team.name} placeholder={t('Team')}
              onChange={e => { setNameDraft(e.target.value); setNameError(null); }}
              onBlur={e => saveName(e.currentTarget.value)}
              onKeyDown={e => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.blur(); }
              }}
              aria-invalid={!!nameError} aria-describedby={nameError ? 'setup-name-error' : undefined}
              className={`${inputClass} w-full max-w-lg text-primary font-bold`} />
            {nameError && <p id="setup-name-error" role="alert" className="text-sm text-bad">{t(nameError)}</p>}
          </>}
        </div>
      </header>
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-4xl mx-auto px-5 py-5 flex flex-col gap-5">
          {step === 1 ? (
            <>
              <fieldset className="space-y-2">
                <legend>{t('Team')}</legend>
                <div className="flex flex-wrap gap-2">
                  {teams.map(x => (
                    <button key={x.id} aria-pressed={pick === x.id} onClick={() => { if (x.id !== pick) chooseTeam(x); }}
                      data-setup-team={x.name} className={`${buttonClass} max-w-full break-words ${pick === x.id ? 'border-primary text-primary' : ''}`}>
                      {teamChoiceLabel(x, teams)}
                    </button>
                  ))}
                </div>
              </fieldset>
              <label className="grid gap-1">
                <span>{t('Opponent')}</span>
                <select value={opponentId} className={`${inputClass} text-secondary`} onChange={e => {
                  const id = e.currentTarget.value;
                  guardChange(opponentDirty, 'Changing the opponent clears the opponent roster and lineup.', 'Change opponent', () => {
                    setOpponentId(id);
                    resetOpponent(opponentChoices.find(option => option.id === id));
                  });
                }}>
                  <option value="">{t('Enter opponent manually')}</option>
                  {opponentChoices.map(option => <option key={option.id} value={option.id}>{teamChoiceLabel(option, teams)}</option>)}
                </select>
              </label>
              <MatchFields opponent={manualOpponent} date={date} setOpponent={setManualOpponent} setDate={setDate}
                hideOpponent={!!opponentTeam} />
              <label className="flex min-h-11 items-center gap-2 text-secondary">
                <input type="checkbox" className="size-5 accent-secondary" checked={scouting} onChange={e => {
                  const enabled = e.currentTarget.checked;
                  guardChange(!enabled && opponentDirty, 'Turning off scouting clears the opponent roster and lineup.', 'Turn off scouting', () => {
                    setScouting(enabled);
                    if (!enabled) resetOpponent(opponentTeam);
                  });
                }} />
                {t('Scout opponent')}
              </label>
              <button onClick={goToRoster} disabled={!team || !opponentName || !validMatchDate(date)}
                data-setup-go className={`${primaryClass} break-words`}>{t('Next')} · {t('Match roster')} · {teamName}</button>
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
                  className={`${primaryClass} max-w-full break-words`}>{t('Next')} · {t('Lineup')} · {teamName}</button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
  return <>
    <div inert={!!confirmation}>{screen}</div>
    {confirmation && (
        <div className="fixed inset-0 z-[145] bg-black/80 text-ink grid place-items-center p-5">
          <div ref={confirmDialog} role="dialog" aria-modal="true" tabIndex={-1} aria-labelledby="setup-confirmation-title"
            className="bg-card rounded-xl border border-line p-5 space-y-3">
            <p id="setup-confirmation-title">{t(confirmation.message)}</p>
            <div className="flex flex-wrap gap-2">
              <button className={buttonClass} onClick={() => setConfirmation(null)}>{t('Cancel')}</button>
              <button className={primaryClass} onClick={() => { setConfirmation(null); confirmation.apply(); }}>{t(confirmation.label)}</button>
            </div>
          </div>
        </div>
      )}
  </>;
}
