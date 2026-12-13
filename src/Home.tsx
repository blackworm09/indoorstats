import { t } from './i18n';
import { useLayoutEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, Settings } from 'lucide-react';
import { GameState, OppLineup, OpponentRosterPlayer, Player, SetLineup } from './types';
import { newId, SavedMatch, Team } from './storage';
import { currentSetNumber, localDate, parseMatchDate, scoreForSet, validMatchDate } from './utils';
import { buttonClass, inputClass, MatchRosterLimitNotice, primaryClass, RosterEditor } from './RosterEditor';
import { usableLineup, validLineup, validateRoster, validRosterIdentities } from './roster';
import { LineupSheet, type StartingLineupEditor } from './Lineup';
import { emptyStartingLineup } from './court';
import { newMatchOpponentDraft, OpponentMatchRoster, selectedOpponentRoster } from './OpponentRosterEditor';
import { OppLineupSheet } from './OppViews';
import { emptyOppLibero, emptyOppLineup } from './opp';
import { MatchDateField } from './MatchDateField';
import { useRosterDialogFocus } from './rosterDialogFocus';
import { FullscreenButton } from './FullscreenButton';
import { SetupActionBar, SetupCancelButton } from './SetupActionBar';

const dateOf = (iso: string) => { const d = parseMatchDate(iso); return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.`; };

function TopBar({ right }: { right?: React.ReactNode }) {
  return (
    <div className="h-16 shrink-0 flex items-center justify-between px-5 lg:px-7 border-b border-line bg-surface">
      <span className="font-display text-xl font-bold tracking-[0.08em]">INDOOR<span className="text-primary">STATS</span></span>
      <div className="flex shrink-0 items-center gap-2"><FullscreenButton />{right}</div>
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
    <div className="h-full flex flex-col bg-background text-ink font-sans" data-home>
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

const opponentInputClass = inputClass.replace('focus-visible:border-primary', 'focus-visible:border-secondary');

export function MatchFields({ opponent, date, setOpponent, setDate, hideOpponent = false, setup = false }: {
  opponent: string; date: string; setOpponent: (value: string) => void; setDate: (value: string, complete: boolean) => void;
  hideOpponent?: boolean;
  setup?: boolean;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {!hideOpponent && <label className="grid gap-1">
        <span>{t('Opponent')}</span>
        <input value={opponent} onChange={e => setOpponent(e.target.value)}
          className={setup ? opponentInputClass : inputClass} data-setup-opp required />
      </label>}
      <MatchDateField value={date} onChange={setDate} calendarOnly={setup} />
    </div>
  );
}

function teamChoiceLabel(team: Team, choices: Team[]) {
  const name = team.name || t('Team');
  const namesakes = choices.filter(option => (option.name || t('Team')) === name);
  return namesakes.length > 1 ? `${name} (${namesakes.indexOf(team) + 1})` : name;
}

const NEW_OPPONENT = 'new';

// IDS-134 R3: both choices share the same native control and team-specific accent.
function TeamSelect({ side, value, onChange, children }: {
  side: 'own' | 'opponent';
  value: string;
  onChange: (value: string) => void;
  children: React.ReactNode;
}) {
  return <label className="grid min-w-0 gap-1">
    <span>{t(side === 'own' ? 'Own team' : 'Opponent')}</span>
    <span className="relative min-w-0">
      <select value={value} onChange={event => onChange(event.currentTarget.value)}
        data-team-select={side} data-selected={!!value}
        className="setup-team-select min-h-11 w-full min-w-0 cursor-pointer appearance-none rounded-lg border bg-card py-2 pl-3 pr-10 font-display text-base font-semibold">
        <option value="" disabled={side === 'own'}>{t('Select a team')}</option>
        {children}
      </select>
      <ChevronDown aria-hidden="true" className={`pointer-events-none absolute right-3 top-1/2 size-5 -translate-y-1/2 ${side === 'own' ? 'text-primary' : 'text-secondary'}`} />
    </span>
  </label>;
}

export function Setup({ teams, prepare, renameTeam, addTeam, onStart, onClose }: {
  teams: Team[];
  prepare: (team: Team, players: Player[], opponent: string, date: string) => GameState;
  renameTeam: (team: Team, name: string) => boolean;
  addTeam: (team: Team) => boolean;
  onStart: (state: GameState, lineup: SetLineup, opponent?: { roster: OpponentRosterPlayer[]; lineup: OppLineup }) => boolean;
  onClose: () => void;
}) {
  const [step, setStep] = useState(1);
  const [pick, setPick] = useState(teams.find(team => team.isDefault)?.id ?? '');
  const [opponentChoice, setOpponentChoice] = useState('');
  const [manualOpponent, setManualOpponent] = useState<string | null>(null);
  const [newOpponentName, setNewOpponentName] = useState('');
  const [acceptedNewName, setAcceptedNewName] = useState('');
  const [teamRoster, setTeamRoster] = useState<Player[]>([]);
  const [teamSaveError, setTeamSaveError] = useState(false);
  const savedCreation = useRef(false);
  const [scouting, setScouting] = useState(false);
  const [date, setDate] = useState(() => localDate());
  const team = teams.find(x => x.id === pick);
  const opponentChoices = teams.filter(x => x.id !== pick);
  const opponentTeam = opponentChoices.find(x => `team:${x.id}` === opponentChoice);
  const creatingOpponent = scouting && opponentChoice === NEW_OPPONENT;
  const manualName = manualOpponent ?? opponentTeam?.name ?? newOpponentName;
  const opponentName = (scouting ? opponentTeam?.name ?? (creatingOpponent ? newOpponentName : '') : manualName).trim();
  const teamName = team?.name || t('Team');
  const total = scouting ? 5 : 3;
  const [pool, setPool] = useState<Player[]>(() => team?.players ?? []);
  // IDS-134 R4: seed the match selection once, when an own team is picked.
  const [selected, setSelected] = useState(() => pool.map(player => player.id));
  const [draftLineup, setDraftLineup] = useState<SetLineup | null>(null);
  const [ownLineupEditor, setOwnLineupEditor] = useState<StartingLineupEditor>();
  const [opponentDraft, setOpponentDraft] = useState(() => newMatchOpponentDraft());
  const [opponentPendingLibero, setOpponentPendingLibero] = useState<OpponentRosterPlayer>();
  const [opponentDirty, setOpponentDirty] = useState(false);
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<{ message: string; label: string; apply: () => void } | null>(null);
  const confirmDialog = useRosterDialogFocus(confirmation !== null);
  const opponentDialog = useRosterDialogFocus(scouting && ((step === 3 && !creatingOpponent) || step === 5));
  const teamRosterHeading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    if (step === 3 && creatingOpponent) teamRosterHeading.current?.focus();
  }, [step, creatingOpponent]);
  const roster = pool.filter(p => selected.includes(p.id));
  const ownDirty = !!team && (pool !== team.players || selected.length !== pool.length || !!draftLineup);

  function guardChange(dirty: boolean, message: string, label: string, apply: () => void) {
    if (dirty) setConfirmation({ message, label, apply });
    else apply();
  }

  function resetOpponent(next?: Team) {
    setOpponentDraft(newMatchOpponentDraft(next?.players));
    setOpponentPendingLibero(undefined);
    setOpponentDirty(false);
  }

  function chooseOpponent(choice: string) {
    if (choice === opponentChoice) return;
    guardChange(opponentDirty || teamRoster.length > 0, 'Changing the opponent clears the opponent roster and lineup.', 'Change opponent', () => {
      if (choice === NEW_OPPONENT && !newOpponentName) setNewOpponentName(manualName);
      setOpponentChoice(choice);
      setTeamRoster([]);
      setTeamSaveError(false);
      setAcceptedNewName('');
      savedCreation.current = false;
      resetOpponent(opponentChoices.find(option => `team:${option.id}` === choice));
    });
  }

  function chooseTeam(next: Team) {
    const sameAsOpponent = next.id === opponentTeam?.id;
    guardChange(ownDirty || nameDraft !== null || (sameAsOpponent && opponentDirty),
      sameAsOpponent ? 'Changing teams clears the own roster and lineup and removes this opponent.'
        : 'Changing teams clears the selected roster and lineup.', 'Change team', () => {
        setPick(next.id);
        setPool(next.players);
        setSelected(next.players.map(player => player.id));
        setDraftLineup(null);
        setOwnLineupEditor(undefined);
        setNameDraft(null);
        setNameError(null);
        if (sameAsOpponent) {
          if (!scouting && manualOpponent === null) setManualOpponent(manualName);
          setOpponentChoice('');
          resetOpponent();
        }
      });
  }

  function goToRoster() {
    const editedNewName = creatingOpponent && acceptedNewName !== opponentName;
    guardChange(editedNewName && teamRoster.length > 0, 'Changing the opponent clears the opponent roster and lineup.', 'Change opponent', () => {
      if (editedNewName) {
        setAcceptedNewName(opponentName);
        setTeamRoster([]);
        setTeamSaveError(false);
      }
      setStep(2);
    });
  }

  function requestClose() {
    requestLineupClose();
  }

  function requestLineupClose(lineupDirty = false) {
    guardChange(lineupDirty || ownDirty || opponentDirty || teamRoster.length > 0 || nameDraft !== null, 'Discard the match setup?', 'Discard', onClose);
  }

  const canSaveTeam = creatingOpponent && !!opponentName && validateRoster(teamRoster, 'team').valid && validRosterIdentities(teamRoster);

  function saveOpponentTeam() {
    if (!canSaveTeam || savedCreation.current) return;
    const next: Team = { id: newId('t'), name: opponentName, players: teamRoster, subLimit: 8 };
    if (!addTeam(next)) {
      setTeamSaveError(true);
      return;
    }
    savedCreation.current = true;
    setOpponentChoice(`team:${next.id}`);
    setTeamRoster([]);
    setTeamSaveError(false);
    resetOpponent(next);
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

  function reconcileOwnDraft(next: Player[]) {
    setDraftLineup(prev => {
      if (!prev) return null;
      if (next.some(p => p.id === prev.liberoId && p.role === 'libero')) return usableLineup(prev, next);
      const usable = usableLineup({ ...prev, liberoId: prev.libero2Id ?? null, libero2Id: null }, next);
      return !prev.liberoId && next.filter(p => p.role === 'libero').length >= 2
        ? { ...usable, liberoId: null, libero2Id: usable.liberoId }
        : usable;
    });
  }
  const updatePlayer = (player: Player) => {
    setPool(prev => prev.map(p => p.id === player.id ? player : p));
    if (roster.some(p => p.id === player.id && p.role !== player.role)) {
      reconcileOwnDraft(roster.map(p => p.id === player.id ? player : p));
    }
  };
  const addPlayer = (player: Player) => {
    setPool(prev => [...prev, player]);
    setSelected(prev => [...prev, player.id]);
  };
  const toggle = (id: string) => {
    const deselect = selected.includes(id);
    setSelected(prev => deselect ? prev.filter(value => value !== id) : [...prev, id]);
    if (deselect) reconcileOwnDraft(roster.filter(p => p.id !== id));
  };
  const canLineup = roster.filter(p => p.role !== 'libero').length >= 6;

  let screen;
  // IDS-134 R2: confirm both match rosters before editing either starting lineup.
  if (step === 3 && creatingOpponent) {
    screen = <div className="h-full flex flex-col bg-background text-ink" data-opponent-team-roster>
      <TopBar right={<SetupCancelButton onClose={requestClose} />} />
      <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:px-8">
        <div className="max-w-3xl mx-auto space-y-4">
          <h1 ref={teamRosterHeading} tabIndex={-1} className="font-display text-3xl font-bold uppercase text-secondary break-words">
            3/5 · {t('Team roster')} · {opponentName}
          </h1>
          <p className="text-mute">{t('Save the full team roster before selecting players for this match.')}</p>
          <RosterEditor players={teamRoster} opponent rosterPolicy="team" addBelowList onAdd={player => setTeamRoster(prev => [...prev, player])}
            onChange={player => setTeamRoster(prev => prev.map(p => p.id === player.id ? player : p))}
            onRemove={id => setTeamRoster(prev => prev.filter(p => p.id !== id))} />
        </div>
      </div>
      <SetupActionBar
        notice={teamSaveError && <p role="alert" className="text-sm text-bad">{t('Changes could not be saved on this device. Check available storage or reload if another tab changed the data.')}</p>}
        navigation={{ back: <button onClick={() => setStep(2)} className={buttonClass}>{t('Back')} · {t('Own match roster')}</button> }}>
        <button onClick={saveOpponentTeam} disabled={!canSaveTeam} className={primaryClass}>{t('Save team')}</button>
      </SetupActionBar>
    </div>;
  } else if (step === 3 && scouting) {
    screen = <div ref={opponentDialog} role="dialog" aria-modal="true" tabIndex={-1}
      aria-label={`${t('Opponent match roster')} · ${opponentName}`}>
      <OpponentMatchRoster draft={opponentDraft} opponentName={opponentName} onClose={requestClose}
        onChange={draft => { setOpponentDraft(draft); setOpponentDirty(true); }}
        setup={{ onBack: () => setStep(2), ownTeamName: teamName }} onNext={() => setStep(4)} />
    </div>;
  } else if (step === 5 && team && draftLineup) {
    const players = selectedOpponentRoster(opponentDraft);
    const pending = players.find(p => p.id === opponentPendingLibero?.id
      && p.role === 'libero' && p.number === opponentPendingLibero.number)?.number;
    const title = `${t('Opponent starting lineup')} · ${opponentName}`;
    screen = <div ref={opponentDialog} role="dialog" aria-modal="true" tabIndex={-1} aria-label={title}>
      <OppLineupSheet setNum={1} initial={opponentDraft.lineup ?? { ...emptyOppLineup(), libero: emptyOppLibero() }} roster={players}
        setupTitle={`5/5 · ${title}`} backLabel="Own starting lineup" initialPendingLibero={pending}
        onClose={requestLineupClose}
        onBackToRoster={(lineup, pendingNumber) => {
          setOpponentDraft(prev => ({ ...prev, lineup }));
          setOpponentPendingLibero(players.find(p => p.role === 'libero' && p.number === pendingNumber));
          setOpponentDirty(true);
          setStep(4);
        }}
        onSave={lineup => {
          setOpponentDraft(prev => ({ ...prev, lineup }));
          onStart(prepare(team, roster, opponentName, date), draftLineup, { roster: players, lineup });
        }} />
    </div>;
  } else if ((step === 3 || step === 4) && team) {
    const state = prepare(team, roster, opponentName, date);
    const initial = draftLineup ?? emptyStartingLineup();
    screen = <LineupSheet players={roster} setNum={1} initial={initial} onClose={requestLineupClose}
      setup={{ teamName, total, nextOpponent: scouting ? opponentName : undefined, editor: ownLineupEditor }}
      onBackToRoster={(lineup, editor) => { setDraftLineup(lineup); setOwnLineupEditor(editor); setStep(scouting ? 3 : 2); }}
      onSave={(lineup, scoutOpp) => {
        if (!validLineup(lineup, roster)) return;
        if (!scoutOpp) { onStart(state, lineup); return; }
        setDraftLineup(lineup);
        setOwnLineupEditor(undefined);
        setStep(5);
      }} />;
  } else screen = (
    <div className="h-full flex flex-col bg-background text-ink font-sans" data-setup>
      <TopBar right={<SetupCancelButton onClose={requestClose} />} />
      <header className="shrink-0 border-b border-line bg-background">
        <div className="max-w-4xl mx-auto px-5 py-3 space-y-2">
          <h1 className="font-display text-3xl font-bold uppercase">{step}/{total} · {t(step === 1 ? 'Match details' : 'Own match roster')}</h1>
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
      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className="max-w-4xl mx-auto px-5 py-5 flex flex-col gap-5">
          {step === 1 ? (
            <>
              <TeamSelect side="own" value={pick} onChange={id => {
                const next = teams.find(option => option.id === id);
                if (next && id !== pick) chooseTeam(next);
              }}>
                {teams.map(option => <option key={option.id} value={option.id}>{teamChoiceLabel(option, teams)}</option>)}
              </TeamSelect>
              <label className="flex min-h-11 items-center gap-2 text-secondary">
                <input type="checkbox" className="size-5 accent-secondary" checked={scouting} onChange={e => setScouting(e.currentTarget.checked)} />
                {t('Scout opponent')}
              </label>
              {scouting && <>
                <TeamSelect side="opponent" value={opponentChoice} onChange={chooseOpponent}>
                  {opponentChoices.map(option => <option key={option.id} value={`team:${option.id}`}>{teamChoiceLabel(option, teams)}</option>)}
                  <option value={NEW_OPPONENT}>{t('Create a team')}</option>
                </TeamSelect>
                {creatingOpponent && <label className="grid gap-1">
                  <span>{t('New team name')}</span>
                  <input value={newOpponentName} onChange={e => setNewOpponentName(e.currentTarget.value)} className={opponentInputClass} required />
                </label>}
              </>}
              <MatchFields opponent={manualName} date={date} setOpponent={setManualOpponent} setDate={setDate} hideOpponent={scouting} setup />
            </>
          ) : (
            <>
              <RosterEditor players={pool} onChange={updatePlayer} onAdd={addPlayer} selected={selected} onToggle={toggle}
                checkboxList toggleOnRowTap showLimitWarning={false} addBelowList />
              {!canLineup && <p className="text-mute">{t('Select at least six non-libero players for the lineup.')}</p>}
            </>
          )}
        </div>
      </div>
      {step === 1 ? <SetupActionBar navigation={{}}>
        <button onClick={goToRoster} disabled={!team || !opponentName || !validMatchDate(date)}
          data-setup-go className={`${primaryClass} min-w-0 max-w-full break-words`}>{t('Next')} · {t('Own match roster')} · {teamName}</button>
      </SetupActionBar> : <SetupActionBar notice={<MatchRosterLimitNotice count={roster.length} own />}
        navigation={{ back: <button onClick={() => setStep(1)} className={buttonClass}>{t('Back')}</button> }}>
        <button onClick={() => setStep(3)} disabled={!validateRoster(roster).valid || !canLineup}
          className={`${primaryClass} min-w-0 max-w-full break-words`}>{t('Next')} · {scouting
            ? `${t('Opponent match roster')} · ${opponentName}` : `${t('Own starting lineup')} · ${teamName}`}</button>
      </SetupActionBar>}
    </div>
  );
  return <>
    <div className="h-full" inert={!!confirmation}>{screen}</div>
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
