import { getLang, t } from './i18n';
import { useLayoutEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, Play, Settings, Trash2 } from 'lucide-react';
import {
  GameState,
  OppLineup,
  OpponentRosterPlayer,
  Player,
  SetLineup,
  type SavedMatch,
  type Team,
  type StartingLineupEditor,
  type OppLineupDraft,
  type OwnLineupDraft,
  type PreparedDraft,
  type SetupDraft,
} from './types';
import { hasStoredMatch, newId, storedMatchStatus } from './storage';
import { initialPreparationStep } from './matchPreparation';
import { currentSetNumber, scoreForSet } from './scoring';
import { localDate, parseMatchDate, validMatchDate } from './matchDate';
import { buttonClass, inputClass, MatchRosterLimitNotice, primaryClass, RosterEditor } from './RosterEditor';
import { activePlayers, usableLineup, validLineup, validateRoster, validRosterIdentities } from './roster';
import { LineupSheet } from './Lineup';
import { emptyStartingLineup } from './court';
import { hasCustomLiberoReplaces } from './liberoSelection';
import { newMatchOpponentDraft, OpponentMatchRoster, selectedOpponentRoster } from './OpponentRosterEditor';
import { OppLineupSheet } from './OppViews';
import { updateOpponentEditor } from './opponentRoster';
import { emptyOppLibero, emptyOppLineup } from './opp';
import { MatchDateField } from './MatchDateField';
import { useRosterDialogFocus } from './rosterDialogFocus';
import { useBackdropCancel } from './useBackdropCancel';
import { FullscreenButton } from './FullscreenButton';
import { MatchHomeButton, SetupActionBar, SetupCancelButton, SetupLink } from './SetupActionBar';

const statusLabel = { prepared: 'Prepared match', 'in-progress': 'Match in progress', completed: 'Completed match' };

function homeMatchStatus(state: GameState) {
  const status = storedMatchStatus(state);
  return status === 'prepared' && (state.pending || Object.values(state.lineups ?? {}).some(lineup => lineup.firstServe))
    ? 'in-progress' : status;
}

function liveSetScore(state: GameState) {
  const set = currentSetNumber({ ...state, setHistory: state.setHistory ?? [] });
  const score = scoreForSet(state.events, set);
  return `${t('Set {n}', { n: set })} · ${score.own}:${score.opponent}`;
}

export function matchIdentity(state: GameState, savedTeamName?: string) {
  const date = validMatchDate(state.matchDate)
    ? new Intl.DateTimeFormat(getLang() === 'de' ? 'de-DE' : 'en-GB', { dateStyle: 'medium' }).format(parseMatchDate(state.matchDate))
    : t('Date unavailable');
  const team = state.teamName?.trim() || savedTeamName?.trim() || t('Team');
  const opponent = state.opponentName?.trim() || t('Opponent');
  return { date, team, opponent, title: `${team} · ${opponent} · ${date}` };
}

function TopBar({ right }: { right?: React.ReactNode }) {
  return (
    <div className="h-16 shrink-0 flex items-center justify-between px-5 lg:px-7 border-b border-line bg-surface">
      <span className="font-display text-xl font-bold tracking-[0.08em]">INDOOR<span className="text-primary">STATS</span></span>
      <div className="flex shrink-0 items-center gap-2"><FullscreenButton />{right}</div>
    </div>
  );
}

export function Home({ state, matches, onResume, onResumeSaved, onDelete, lifecycleBlocked, onNew, onOpen, onTeam, onSettings, onHistory,
  creation, onResumeCreation, onDeleteCreation }: {
  state: GameState; matches: SavedMatch[];
  onResume: () => void; onNew: () => void; onOpen: (id: string | null) => void;
  onResumeSaved: (id: string) => void; onDelete: (id: string | null) => void; lifecycleBlocked: boolean;
  onTeam: () => void; onSettings: () => void; onHistory: () => void;
  creation?: SetupDraft | null; onResumeCreation?: () => void; onDeleteCreation?: () => void;
}) {
  const setNum = currentSetNumber(state);
  const sc = scoreForSet(state.events, setNum);
  const currentStatus = homeMatchStatus(state);
  const hasCurrent = hasStoredMatch(state);
  // IDS-146 A3: a set break is part of the same resumable match.
  const canResumeCurrent = hasCurrent && currentStatus !== 'completed';
  const recent = matches.filter(match => match.id !== state.matchId).slice(0, canResumeCurrent ? 3 : 5);
  const rows = [
    ...(hasCurrent ? [{ id: null, state, status: currentStatus, identity: matchIdentity(state) }] : []),
    ...recent.map(match => ({ id: match.id, state: match.state, status: homeMatchStatus(match.state),
      identity: matchIdentity(match.state, match.teamName) })),
  ];
  return (
    <div className="h-full flex flex-col bg-background text-ink font-sans" data-home>
      <TopBar right={<button onClick={onSettings} aria-label={t('Settings')} className={buttonClass}><Settings className="w-5 h-5" /></button>} />
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-3xl mx-auto px-5 py-8 lg:py-10 flex flex-col gap-7">
          {canResumeCurrent ? (
            <>
              <div className="rounded-2xl border border-[#3A404A] bg-card p-6 flex flex-col sm:flex-row sm:items-center gap-5" data-resume>
                <div className="flex-1 min-w-0">
                  <div className="font-display text-xs font-bold tracking-[0.14em] uppercase text-mute">{t(statusLabel[currentStatus])}</div>
                  <div className="font-display text-2xl lg:text-3xl font-bold tracking-[0.04em] uppercase mt-1 truncate">{state.teamName || t('Team')} <span className="text-mute">vs</span> {state.opponentName || t('Opponent')}</div>
                  {currentStatus !== 'prepared' && <div className="flex items-baseline gap-4 mt-1.5">
                    <span className="font-display text-4xl font-bold"><span className="text-primary">{state.sets.own}</span><span className="text-mute"> : </span><span className="text-secondary">{state.sets.opponent}</span></span>
                    <span className="font-display text-base font-bold tracking-[0.08em] uppercase text-mute">{t('Set')} {setNum} · {sc.own}:{sc.opponent}</span>
                  </div>}
                </div>
                <button type="button" onClick={onResume} disabled={lifecycleBlocked} data-resume-btn
                  className="h-20 sm:w-64 rounded-xl bg-ink text-[#0D0F12] font-display text-2xl font-bold tracking-[0.12em] uppercase disabled:opacity-40">{t('Resume')}</button>
              </div>
              <button onClick={onNew} disabled={lifecycleBlocked || !!creation} data-new-match className="self-start h-14 px-6 rounded-xl border border-line font-display text-lg font-bold tracking-[0.12em] uppercase">{t('New match')}</button>
            </>
          ) : (
            <button onClick={onNew} disabled={lifecycleBlocked || !!creation} data-new-match className="h-28 rounded-2xl bg-ink text-[#0D0F12] font-display text-3xl font-bold tracking-[0.12em] uppercase">+ {t('New match')}</button>
          )}
          {creation && <section data-creation-draft className="rounded-xl border border-line bg-card p-4">
            <h2 className="font-display text-xl font-bold">{t('Unfinished match setup')}</h2>
            <p className="break-words text-sm text-mute">{creation.manualOpponent ?? (creation.newOpponentName || t('Match details'))}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button onClick={onResumeCreation} disabled={lifecycleBlocked} className={primaryClass}>{t('Resume setup')}</button>
              <button onClick={onDeleteCreation} disabled={lifecycleBlocked} className={buttonClass}>{t('Delete setup draft')}</button>
            </div>
          </section>}
          <div className="grid gap-3 sm:grid-cols-2">
            <button onClick={onTeam} data-home-team className={buttonClass}>{t('Teams')}</button>
            <button onClick={onHistory} className={buttonClass}>{t('Match history')}</button>
          </div>
          {rows.length > 0 && (
            <div>
              <div className="font-display text-xs font-bold tracking-[0.14em] uppercase text-mute mb-2">{t('Recent matches')}</div>
              <ul>
                {rows.map(({ id, state: match, status, identity }, index) => (
                  <li key={id === null ? 'active' : `archive-${id}-${index}`} data-recent data-current={id === null || undefined}
                    className="flex flex-wrap items-center gap-2 border-t border-line py-2">
                    <button onClick={() => onOpen(id)} data-recent-open className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-lg px-2 py-1 text-start focus-visible:outline-2 focus-visible:outline-primary">
                      <span className="min-w-0 flex-1">
                        <span className="block text-xs text-mute">{identity.date} · {id === null && <>{t('Current match')} · </>}{t(statusLabel[status])}</span>
                        <span className="block wrap-anywhere font-display text-lg font-bold">
                          <span className="text-primary">{identity.team}</span> <span className="text-mute">vs</span> <span className="text-secondary">{identity.opponent}</span>
                        </span>
                        {status !== 'prepared' && match.sets && <span className="block text-sm tabular-nums">{t('Set score')} · {match.sets.own}–{match.sets.opponent}</span>}
                        {status === 'in-progress' && match.events?.some(event => event.kind === 'point' || (event.kind === 'stat' && !!event.point)) && match.sets &&
                          <span className="block text-sm tabular-nums">{liveSetScore(match)}</span>}
                      </span>
                      <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-mute" />
                    </button>
                    {status !== 'completed' && <button type="button" onClick={id === null ? onResume : () => onResumeSaved(id)} disabled={lifecycleBlocked}
                      data-recent-resume aria-label={t('Resume match {match}', { match: identity.title })}
                      className={`${buttonClass} inline-flex items-center gap-2 px-2 sm:px-3`}><Play aria-hidden="true" className="size-4" />{t('Resume')}</button>}
                    <button type="button" onClick={() => onDelete(id)} disabled={lifecycleBlocked} data-recent-delete
                      aria-label={t('Delete match {match}', { match: identity.title })}
                      className={`${buttonClass} grid size-11 shrink-0 place-items-center !px-0 text-bad`}><Trash2 aria-hidden="true" className="size-5" /></button>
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

type PreparationSaves = {
  onSaveOwn: (id: string, lineup: SetLineup, scout: boolean) => boolean;
  onSaveOpponent: (id: string, lineup: OppLineup) => boolean;
};

export function Setup({ teams, prepare, renameTeam, addTeam, onPrepare, onSaveOwn, onSaveOpponent, onClose, initial, onPause }: {
  teams: Team[];
  initial?: SetupDraft;
  onPause?: (draft: SetupDraft) => void;
  prepare: (team: Team, players: Player[], opponent: string, date: string) => GameState;
  renameTeam: (team: Team, name: string) => boolean;
  addTeam: (team: Team) => boolean;
  onPrepare: (state: GameState) => boolean;
  onClose: () => void;
} & PreparationSaves) {
  const [step, setStep] = useState(initial?.step ?? 1);
  const [matchId] = useState(() => initial?.id ?? newId('m'));
  const [committedDraft, setCommittedDraft] = useState<string | null>(null);
  const [confirmedOwn, setConfirmedOwn] = useState<SetLineup | null>(null);
  const [pick, setPick] = useState(initial?.pick ?? teams.find(team => team.isDefault)?.id ?? '');
  const [opponentChoice, setOpponentChoice] = useState(initial?.opponentChoice ?? '');
  const [manualOpponent, setManualOpponent] = useState<string | null>(initial?.manualOpponent ?? null);
  const [newOpponentName, setNewOpponentName] = useState(initial?.newOpponentName ?? '');
  const [acceptedNewName, setAcceptedNewName] = useState(initial?.acceptedNewName ?? '');
  const [teamRoster, setTeamRoster] = useState<Player[]>(initial?.teamRoster ?? []);
  const [teamSaveError, setTeamSaveError] = useState(false);
  const savedCreation = useRef(false);
  const [scouting, setScouting] = useState(initial?.scouting ?? false);
  const [date, setDate] = useState(() => initial?.date ?? localDate());
  const team = teams.find(x => x.id === pick);
  const opponentChoices = teams.filter(x => x.id !== pick);
  const opponentTeam = opponentChoices.find(x => `team:${x.id}` === opponentChoice);
  const creatingOpponent = scouting && opponentChoice === NEW_OPPONENT;
  const manualName = manualOpponent ?? opponentTeam?.name ?? newOpponentName;
  const opponentName = (scouting ? opponentTeam?.name ?? (creatingOpponent ? newOpponentName : '') : manualName).trim();
  const teamName = team?.name || t('Team');
  const total = scouting ? 5 : 3;
  const [pool, setPool] = useState<Player[]>(() => initial?.pool ?? team?.players ?? []);
  // IDS-134 R4: seed the match selection once, when an own team is picked.
  const [selected, setSelected] = useState(() => initial?.selected ?? pool.map(player => player.id));
  const [draftLineup, setDraftLineup] = useState<SetLineup | null>(initial?.own?.lineup ?? null);
  const [ownLineupEditor, setOwnLineupEditor] = useState<StartingLineupEditor>(initial?.own?.editor);
  const [opponentEditor, setOpponentEditor] = useState<OppLineupDraft>(initial?.opponentEditor);
  const [opponentDraft, setOpponentDraft] = useState(() => initial?.opponent ?? newMatchOpponentDraft());
  const [opponentPendingLibero, setOpponentPendingLibero] = useState<OpponentRosterPlayer>(initial?.pendingOpponentLibero);
  const [opponentDirty, setOpponentDirty] = useState(initial?.opponentDirty ?? false);
  const [nameDraft, setNameDraft] = useState<string | null>(initial?.nameDraft ?? null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<{ message: string; label: string; apply: () => void } | null>(null);
  const confirmDialog = useRosterDialogFocus(confirmation !== null);
  const cancelConfirmation = () => setConfirmation(null);
  const confirmBackdrop = useBackdropCancel(cancelConfirmation);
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
    setOpponentEditor(undefined);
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

  function pauseSetup(own?: OwnLineupDraft, opponentSheet?: OppLineupDraft) {
    onPause?.({ id: matchId, step, pick, scouting, date, manualOpponent, opponentChoice, newOpponentName,
      acceptedNewName, teamRoster, pool, selected, nameDraft, opponent: opponentDraft, opponentDirty,
      pendingOpponentLibero: opponentPendingLibero,
      own: own ?? (draftLineup ? { lineup: draftLineup, editor: ownLineupEditor ?? {
        libMode: draftLineup.libero2Id ? 2 : draftLineup.liberoId ? 1 : 0,
        pendingLibero: null, customLiberoReplaces: hasCustomLiberoReplaces(draftLineup, roster), pendingLiberoReplaces: [],
      } } : undefined),
      opponentEditor: opponentSheet ?? opponentEditor,
    });
  }
  function requestClose() {
    if (onPause) pauseSetup();
    else requestLineupClose();
  }
  const headerAction = onPause ? <MatchHomeButton onHome={requestClose} /> : <SetupCancelButton onClose={requestClose} />;

  // The committed roster snapshot is the boundary between creation and preparation.
  function preparedDraft(): GameState | null {
    if (!team) return null;
    return { ...prepare(team, roster, opponentName, date), matchId, oppScout: scouting,
      oppRoster: scouting ? selectedOpponentRoster(opponentDraft) : [] };
  }
  function confirmRosters() {
    const draft = preparedDraft();
    if (!draft || !onPrepare(draft)) return;
    setCommittedDraft(JSON.stringify(draft));
    setStep(scouting ? 4 : 3);
  }
  function requestLineupClose(lineupDirty = false) {
    if (committedDraft !== null) {
      const dirty = lineupDirty || JSON.stringify(preparedDraft()) !== committedDraft
        || (!!draftLineup && JSON.stringify(draftLineup) !== JSON.stringify(confirmedOwn))
        || !!ownLineupEditor || !!opponentDraft.lineup || !!opponentPendingLibero || teamRoster.length > 0 || nameDraft !== null;
      guardChange(dirty, 'Discard unsaved setup changes? The prepared match remains saved.', 'Discard', onClose);
      return;
    }
    guardChange(lineupDirty || ownDirty || opponentDirty || teamRoster.length > 0 || nameDraft !== null, 'Discard the match setup?', 'Discard', onClose);
  }

  const canSaveTeam = creatingOpponent && !!opponentName && validateRoster(teamRoster).valid && validRosterIdentities(teamRoster);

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
      <TopBar right={headerAction} />
      <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:px-8">
        <div className="max-w-3xl mx-auto space-y-4">
          <h1 ref={teamRosterHeading} tabIndex={-1} className="font-display text-3xl font-bold uppercase text-secondary break-words">
            3/5 · {t('Team roster')} · {opponentName}
          </h1>
          <p className="text-mute">{t('Save the full team roster before selecting players for this match.')}</p>
          <RosterEditor players={teamRoster} opponent addBelowList onAdd={player => setTeamRoster(prev => [...prev, player])}
            onChange={player => setTeamRoster(prev => prev.map(p => p.id === player.id ? player : p))}
            onRemove={id => setTeamRoster(prev => prev.filter(p => p.id !== id))} />
        </div>
      </div>
      <SetupActionBar
        notice={teamSaveError && <p role="alert" className="text-sm text-bad">{t('Changes could not be saved on this device. Check available storage or reload if another tab changed the data.')}</p>}
        navigation={{ back: <SetupLink target="Own match roster" direction="back" onClick={() => setStep(2)} className={buttonClass} /> }}>
        <button onClick={saveOpponentTeam} disabled={!canSaveTeam} className={primaryClass}>{t('Save team')}</button>
      </SetupActionBar>
    </div>;
  } else if (step === 3 && scouting) {
    screen = <div ref={opponentDialog} role="dialog" aria-modal="true" tabIndex={-1}
      aria-label={`${t('Opponent match roster')} · ${opponentName}`}>
      <OpponentMatchRoster draft={opponentDraft} opponentName={opponentName} onClose={requestClose}
        onHome={onPause && requestClose}
        onChange={draft => {
          setOpponentDraft(draft);
          setOpponentDirty(true);
          setOpponentEditor(previous => previous && draft.lineup
            ? updateOpponentEditor(previous, draft.lineup, selectedOpponentRoster(opponentDraft), selectedOpponentRoster(draft))
            : undefined);
        }}
        setup={{ onBack: () => setStep(2) }} onNext={confirmRosters} />
    </div>;
  } else if (step === 5 && team && draftLineup) {
    const players = selectedOpponentRoster(opponentDraft);
    const pending = players.find(p => p.id === opponentPendingLibero?.id
      && p.role === 'libero' && p.number === opponentPendingLibero.number)?.number;
    const title = `${t('Opponent starting lineup')} · ${opponentName}`;
    screen = <div ref={opponentDialog} role="dialog" aria-modal="true" tabIndex={-1} aria-label={title}>
      <OppLineupSheet setNum={1} initial={opponentDraft.lineup ?? { ...emptyOppLineup(), libero: emptyOppLibero() }} roster={players}
        setupTitle={`5/5 · ${title}`} backLabel="Own starting lineup" initialPendingLibero={pending}
        onClose={requestLineupClose} editor={opponentEditor}
        onPause={onPause && (draft => pauseSetup(undefined, draft))}
        onBackToRoster={editor => {
          setOpponentEditor(editor);
          setOpponentDraft(prev => ({ ...prev, lineup: editor.lineup }));
          setOpponentPendingLibero(players.find(p => p.role === 'libero' && p.number === editor.pending));
          setOpponentDirty(true);
          setStep(4);
        }}
        onSave={lineup => {
          setOpponentDraft(prev => ({ ...prev, lineup }));
          onSaveOpponent(matchId, lineup);
        }} />
    </div>;
  } else if ((step === 3 || step === 4) && team) {
    const initial = draftLineup ?? emptyStartingLineup();
    screen = <LineupSheet players={roster} setNum={1} initial={initial} onClose={requestLineupClose}
      onPause={onPause && (draft => pauseSetup(draft))}
      setup={{ teamName, total, nextOpponent: scouting ? opponentName : undefined, editor: ownLineupEditor }}
      onBackToRoster={(lineup, editor) => { setDraftLineup(lineup); setOwnLineupEditor(editor); setStep(scouting ? 3 : 2); }}
      onSave={(lineup, scoutOpp) => {
        if (!validLineup(lineup, roster) || !onSaveOwn(matchId, lineup, scoutOpp)) return;
        if (!scoutOpp) return;
        setConfirmedOwn(lineup);
        setDraftLineup(lineup);
        setOwnLineupEditor(undefined);
        setStep(5);
      }} />;
  } else screen = (
    <div className="h-full flex flex-col bg-background text-ink font-sans" data-setup>
      <TopBar right={headerAction} />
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
                checkboxList toggleOnRowTap addBelowList />
              {!canLineup && <p className="text-mute">{t('Select at least six non-libero players for the lineup.')}</p>}
            </>
          )}
        </div>
      </div>
      {step === 1 ? <SetupActionBar navigation={{}}>
        <SetupLink target="Own match roster" direction="forward" onClick={goToRoster} disabled={!team || !opponentName || !validMatchDate(date)}
          data-setup-go className={primaryClass} />
      </SetupActionBar> : <SetupActionBar notice={<MatchRosterLimitNotice count={roster.length} own />}
        navigation={{ back: <SetupLink target="Match details" direction="back" onClick={() => setStep(1)} className={buttonClass} /> }}>
        <SetupLink target={creatingOpponent ? 'Team roster' : scouting ? 'Opponent match roster' : 'Own starting lineup'}
          direction="forward" onClick={() => scouting ? setStep(3) : confirmRosters()}
          disabled={!validateRoster(roster).valid || !validRosterIdentities(roster) || !canLineup} className={primaryClass} />
      </SetupActionBar>}
    </div>
  );
  return <>
    <div className="h-full" inert={!!confirmation}>{screen}</div>
    {confirmation && (
        <div {...confirmBackdrop} className="fixed inset-0 z-[145] bg-black/80 text-ink grid place-items-center p-5">
          <div ref={confirmDialog} role="dialog" aria-modal="true" tabIndex={-1} aria-labelledby="setup-confirmation-title"
            className="bg-card rounded-xl border border-line p-5 space-y-3">
            <p id="setup-confirmation-title">{t(confirmation.message)}</p>
            <div className="flex flex-wrap gap-2">
              <button className={buttonClass} onClick={cancelConfirmation}>{t('Cancel')}</button>
              <button className={primaryClass} onClick={() => { setConfirmation(null); confirmation.apply(); }}>{t(confirmation.label)}</button>
            </div>
          </div>
        </div>
      )}
  </>;
}

// IDS-146: after Home/reload, reopen only the unfinished preparation using match snapshots.
// The original creation wizard (including its back navigation) is not reconstructed from master teams.
export function PreparedLineups({ state, onSaveOwn, onSaveOpponent, onClose, initial, onPause }: {
  state: GameState; onClose: () => void; initial?: PreparedDraft; onPause?: (draft: PreparedDraft) => void;
} & PreparationSaves) {
  const [side, setSide] = useState<'own' | 'opponent'>(() => initial?.side ?? initialPreparationStep(state) ?? 'own');
  const [ownEditor, setOwnEditor] = useState<OwnLineupDraft>(initial?.own);
  const [opponentEditor, setOpponentEditor] = useState<OppLineupDraft>(initial?.opponent);
  const [confirmClose, setConfirmClose] = useState(false);
  const opponentDialog = useRosterDialogFocus(side === 'opponent');
  const confirmation = useRosterDialogFocus(confirmClose);
  const cancelClose = () => setConfirmClose(false);
  const closeBackdrop = useBackdropCancel(cancelClose);
  const id = state.matchId!;
  const roster = activePlayers(state);
  const scout = !!state.oppScout;
  const total = scout ? 5 : 3;
  const requestClose = (dirty = false) => {
    if (dirty || opponentEditor) setConfirmClose(true);
    else onClose();
  };
  return <>
    <div className="h-full" inert={confirmClose}>
      {side === 'own' ? <LineupSheet key="prepared-own" players={roster} setNum={1}
        initial={ownEditor?.lineup ?? (state.lineups[1] ? usableLineup(state.lineups[1], roster) : emptyStartingLineup())}
        initialEditor={ownEditor?.editor} onPause={onPause && (draft => onPause({ side, own: draft, opponent: opponentEditor }))}
        setup={{ teamName: state.teamName || t('Team'), total, nextOpponent: scout ? state.opponentName : undefined }}
        onClose={requestClose} onSave={(lineup, wantsScout) => {
          if (onSaveOwn(id, lineup, wantsScout) && wantsScout) { setOwnEditor(undefined); setSide('opponent'); }
        }} /> : <div ref={opponentDialog} role="dialog" aria-modal="true" tabIndex={-1}
          aria-label={t('Opponent starting lineup')}>
        <OppLineupSheet key="prepared-opponent" setNum={1} roster={state.oppRoster ?? []}
          initial={opponentEditor?.lineup ?? state.oppLineups?.[1] ?? { ...emptyOppLineup(), libero: emptyOppLibero() }}
          setupTitle={`5/5 · ${t('Opponent starting lineup')} · ${state.opponentName}`} backLabel="Own starting lineup"
          onClose={requestClose} editor={opponentEditor}
          onPause={onPause && (draft => onPause({ side, own: ownEditor, opponent: draft }))}
          onBackToRoster={editor => { setOpponentEditor(editor); setSide('own'); }}
          onSave={lineup => onSaveOpponent(id, lineup)} />
      </div>}
    </div>
    {confirmClose && <div {...closeBackdrop} className="fixed inset-0 z-[145] bg-black/80 text-ink grid place-items-center p-5">
      <div ref={confirmation} role="dialog" aria-modal="true" tabIndex={-1} aria-labelledby="prepared-close-title" className="bg-card rounded-xl border border-line p-5 space-y-3">
        <p id="prepared-close-title">{t('Discard unsaved setup changes? The prepared match remains saved.')}</p>
        <div className="flex flex-wrap gap-2">
          <button className={buttonClass} onClick={cancelClose}>{t('Cancel')}</button>
          <button className={primaryClass} onClick={onClose}>{t('Discard')}</button>
        </div>
      </div>
    </div>}
  </>;
}
