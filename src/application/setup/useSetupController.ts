import { useRef, useState } from 'react';
import type { GameState } from '../../contracts/match';
import type { OppLineup, OpponentRosterPlayer, Player, SetLineup, Team } from '../../contracts/lineup';
import type {
  OpponentDraft,
  StartingLineupEditor,
  OppLineupDraft,
  OwnLineupDraft,
  SetupDraft,
  PreparedDraft,
} from '../../contracts/resume';
import { newId } from '../../infrastructure/identity/newId';
import { localDate, validMatchDate } from '../../domain/match/matchDate';
import { usableLineup, validLineup, validateRoster, validRosterIdentities } from '../../domain/roster/roster';
import { hasCustomLiberoReplaces } from '../../domain/lineup/liberoSelection';
import { newMatchOpponentDraft, selectedOpponentRoster, withAddedPlayers } from './opponentDraft';
import { updateOpponentEditor } from '../../domain/roster/opponentRoster';
import type { PreparationSaves } from '../../contracts/setupContracts';

export const NEW_OPPONENT = 'new';

export type SetupProps = PreparationSaves & {
  teams: Team[];
  initial?: SetupDraft;
  preparedState?: GameState;
  onCompletePreparation?: () => void;
  onPause?: (draft: SetupDraft) => void;
  prepare: (team: Team, players: Player[], opponent: string, date: string) => GameState;
  renameTeam: (team: Team, name: string) => boolean;
  addTeam: (team: Team) => boolean;
  onPrepare: (state: GameState) => boolean;
  onSaveOpponentRoster: (players: OpponentRosterPlayer[]) => boolean;
  onClose: () => void;
};

export function useSetupController({
  teams,
  prepare,
  renameTeam,
  addTeam,
  onPrepare,
  onSaveOwn,
  onSaveOpponent,
  onClose,
  initial,
  onPause,
  preparedState,
}: SetupProps) {
  const [step, setStep] = useState(initial?.step ?? 1);
  const [preparationSide, setPreparationSide] = useState<PreparedDraft['side']>(
    initial?.preparationSide ?? (initial?.step === 5 ? 'opponent' : initial?.own ? 'own' : 'overview'),
  );
  const [matchId] = useState(() => initial?.id ?? newId('m'));
  const [committedDraft, setCommittedDraft] = useState<string | null>(null);
  const [confirmedOwn, setConfirmedOwn] = useState<SetLineup | null>(null);
  const [pick, setPick] = useState(initial?.pick ?? teams.find((team) => team.isDefault)?.id ?? '');
  const [opponentChoice, setOpponentChoice] = useState(initial?.opponentChoice ?? '');
  const [manualOpponent, setManualOpponent] = useState<string | null>(initial?.manualOpponent ?? null);
  const [newOpponentName, setNewOpponentName] = useState(initial?.newOpponentName ?? '');
  const [acceptedNewName, setAcceptedNewName] = useState(initial?.acceptedNewName ?? '');
  const [teamRoster, setTeamRoster] = useState<Player[]>(initial?.teamRoster ?? []);
  const [teamSaveError, setTeamSaveError] = useState(false);
  const savedCreation = useRef(false);
  const [scouting, setScouting] = useState(initial?.scouting ?? false);
  const [date, setDate] = useState(() => initial?.date ?? localDate());
  const team = teams.find((x) => x.id === pick);
  const opponentChoices = teams.filter((x) => x.id !== pick);
  const opponentTeam = opponentChoices.find((x) => `team:${x.id}` === opponentChoice);
  const creatingOpponent = scouting && opponentChoice === NEW_OPPONENT;
  const manualName = manualOpponent ?? opponentTeam?.name ?? newOpponentName;
  const opponentName = (
    scouting ? (opponentTeam?.name ?? (creatingOpponent ? newOpponentName : '')) : manualName
  ).trim();
  const total: 3 | 5 = scouting ? 5 : 3;
  const [pool, setPool] = useState<Player[]>(() => initial?.pool ?? team?.players ?? []);
  // IDS-134 R4: seed the match selection once, when an own team is picked.
  const [selected, setSelected] = useState(() => initial?.selected ?? pool.map((player) => player.id));
  const [draftLineup, setDraftLineup] = useState<SetLineup | null>(initial?.own?.lineup ?? null);
  const [ownLineupEditor, setOwnLineupEditor] = useState<StartingLineupEditor>(initial?.own?.editor);
  const [opponentEditor, setOpponentEditor] = useState<OppLineupDraft>(initial?.opponentEditor);
  const [opponentDraft, setOpponentDraft] = useState(() => initial?.opponent ?? newMatchOpponentDraft());
  const [opponentPendingLibero, setOpponentPendingLibero] = useState<OpponentRosterPlayer>(
    initial?.pendingOpponentLibero,
  );
  const [opponentDirty, setOpponentDirty] = useState(initial?.opponentDirty ?? false);
  const [nameDraft, setNameDraft] = useState<string | null>(initial?.nameDraft ?? null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<{ message: string; label: string; apply: () => void } | null>(null);
  const roster = pool.filter((p) => selected.includes(p.id));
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
    guardChange(
      opponentDirty || teamRoster.length > 0,
      'Changing the opponent clears the opponent roster and lineup.',
      'Change opponent',
      () => {
        if (choice === NEW_OPPONENT && !newOpponentName) setNewOpponentName(manualName);
        setOpponentChoice(choice);
        setTeamRoster([]);
        setTeamSaveError(false);
        setAcceptedNewName('');
        savedCreation.current = false;
        resetOpponent(opponentChoices.find((option) => `team:${option.id}` === choice));
      },
    );
  }

  function chooseTeam(id: string) {
    const next = teams.find((option) => option.id === id);
    if (!next || id === pick) return;
    const sameAsOpponent = next.id === opponentTeam?.id;
    guardChange(
      ownDirty || nameDraft !== null || (sameAsOpponent && opponentDirty),
      sameAsOpponent
        ? 'Changing teams clears the own roster and lineup and removes this opponent.'
        : 'Changing teams clears the selected roster and lineup.',
      'Change team',
      () => {
        setPick(next.id);
        setPool(next.players);
        setSelected(next.players.map((player) => player.id));
        setDraftLineup(null);
        setOwnLineupEditor(undefined);
        setNameDraft(null);
        setNameError(null);
        if (sameAsOpponent) {
          if (!scouting && manualOpponent === null) setManualOpponent(manualName);
          setOpponentChoice('');
          resetOpponent();
        }
      },
    );
  }

  function goToRoster() {
    const editedNewName = creatingOpponent && acceptedNewName !== opponentName;
    guardChange(
      editedNewName && teamRoster.length > 0,
      'Changing the opponent clears the opponent roster and lineup.',
      'Change opponent',
      () => {
        if (editedNewName) {
          setAcceptedNewName(opponentName);
          setTeamRoster([]);
          setTeamSaveError(false);
        }
        setStep(2);
      },
    );
  }

  function pauseSetup(own?: OwnLineupDraft, opponentSheet?: OppLineupDraft, preparation?: PreparedDraft) {
    onPause?.({
      id: matchId,
      step,
      pick,
      scouting,
      date,
      manualOpponent,
      opponentChoice,
      newOpponentName,
      acceptedNewName,
      teamRoster,
      pool,
      selected,
      nameDraft,
      opponent: opponentDraft,
      opponentDirty,
      pendingOpponentLibero: opponentPendingLibero,
      own: preparation
        ? preparation.own
        : (own ??
          (draftLineup
            ? {
                lineup: draftLineup,
                editor: ownLineupEditor ?? {
                  libMode: draftLineup.libero2Id ? 2 : draftLineup.liberoId ? 1 : 0,
                  pendingLibero: null,
                  customLiberoReplaces: hasCustomLiberoReplaces(draftLineup, roster),
                  pendingLiberoReplaces: [],
                },
              }
            : undefined)),
      opponentEditor: preparation ? preparation.opponent : (opponentSheet ?? opponentEditor),
      preparationSide: preparation?.side ?? preparationSide,
    });
  }
  function requestClose() {
    if (onPause) pauseSetup();
    else requestLineupClose();
  }

  // The committed roster snapshot is the boundary between creation and preparation.
  function preparedDraft(): GameState | null {
    if (!team) return null;
    return {
      ...prepare(team, roster, opponentName, date),
      matchId,
      oppScout: scouting,
      oppRoster: scouting ? selectedOpponentRoster(opponentDraft) : [],
    };
  }
  function confirmRosters() {
    const draft = preparedDraft();
    if (!draft || !onPrepare(draft)) return;
    setCommittedDraft(JSON.stringify(draft));
    setPreparationSide('overview');
    setStep(scouting ? 4 : 3);
  }
  function requestLineupClose(lineupDirty = false) {
    if (committedDraft !== null) {
      const dirty =
        lineupDirty ||
        JSON.stringify(preparedDraft()) !== committedDraft ||
        (!!draftLineup && JSON.stringify(draftLineup) !== JSON.stringify(confirmedOwn)) ||
        !!ownLineupEditor ||
        !!opponentDraft.lineup ||
        !!opponentPendingLibero ||
        teamRoster.length > 0 ||
        nameDraft !== null;
      guardChange(dirty, 'Discard unsaved setup changes? The prepared match remains saved.', 'Discard', onClose);
      return;
    }
    guardChange(
      lineupDirty || ownDirty || opponentDirty || teamRoster.length > 0 || nameDraft !== null,
      'Discard the match setup?',
      'Discard',
      onClose,
    );
  }

  const canSaveTeam =
    creatingOpponent && !!opponentName && validateRoster(teamRoster).valid && validRosterIdentities(teamRoster);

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
      setNameError(
        'Changes could not be saved on this device. Check available storage or reload if another tab changed the data.',
      );
      return;
    }
    setNameDraft(null);
    setNameError(null);
  }

  function reconcileOwnDraft(next: Player[]) {
    setDraftLineup((prev) => {
      if (!prev) return null;
      if (next.some((p) => p.id === prev.liberoId && p.role === 'libero')) return usableLineup(prev, next);
      const usable = usableLineup({ ...prev, liberoId: prev.libero2Id ?? null, libero2Id: null }, next);
      return !prev.liberoId && next.filter((p) => p.role === 'libero').length >= 2
        ? { ...usable, liberoId: null, libero2Id: usable.liberoId }
        : usable;
    });
  }
  const updatePlayer = (player: Player) => {
    setPool((prev) => prev.map((p) => (p.id === player.id ? player : p)));
    if (roster.some((p) => p.id === player.id && p.role !== player.role)) {
      reconcileOwnDraft(roster.map((p) => (p.id === player.id ? player : p)));
    }
  };
  const addPlayer = (player: Player) => {
    setPool((prev) => [...prev, player]);
    setSelected((prev) => [...prev, player.id]);
  };
  const toggle = (id: string) => {
    const deselect = selected.includes(id);
    setSelected((prev) => (deselect ? prev.filter((value) => value !== id) : [...prev, id]));
    if (deselect) reconcileOwnDraft(roster.filter((p) => p.id !== id));
  };
  const canLineup = roster.filter((p) => p.role !== 'libero').length >= 6;
  const canAdvanceOwnRoster =
    !!team?.name.trim() &&
    nameDraft === null &&
    nameError === null &&
    validateRoster(roster).valid &&
    validRosterIdentities(roster) &&
    canLineup;

  function cancelConfirmation() {
    setConfirmation(null);
  }

  function applyConfirmation() {
    if (!confirmation) return;
    setConfirmation(null);
    confirmation.apply();
  }

  function changeName(value: string) {
    setNameDraft(value);
    setNameError(null);
  }

  function addOpponentTeamPlayer(player: Player) {
    setTeamRoster((prev) => [...prev, player]);
  }

  function changeOpponentTeamPlayer(player: Player) {
    setTeamRoster((prev) => prev.map((p) => (p.id === player.id ? player : p)));
  }

  function removeOpponentTeamPlayer(id: string) {
    setTeamRoster((prev) => prev.filter((p) => p.id !== id));
  }

  function changeOpponentRoster(draft: OpponentDraft) {
    setOpponentDraft(draft);
    setOpponentDirty(true);
    setOpponentEditor((previous) =>
      previous && draft.lineup
        ? updateOpponentEditor(
            previous,
            draft.lineup,
            selectedOpponentRoster(opponentDraft),
            selectedOpponentRoster(draft),
          )
        : undefined,
    );
  }

  const opponentPlayers = step === 5 && team && draftLineup ? selectedOpponentRoster(opponentDraft) : [];
  const pendingOpponentLibero = opponentPlayers.find(
    (p) => p.id === opponentPendingLibero?.id && p.role === 'libero' && p.number === opponentPendingLibero.number,
  )?.number;

  function backFromPreparation(draft: PreparedDraft) {
    setDraftLineup(draft.own?.lineup ?? null);
    setOwnLineupEditor(draft.own?.editor);
    setOpponentEditor(draft.opponent);
    setOpponentDraft((prev) => ({
      ...withAddedPlayers(prev, preparedState?.oppRoster),
      lineup: draft.opponent?.lineup ?? null,
    }));
    setOpponentPendingLibero(
      selectedOpponentRoster(opponentDraft).find((p) => p.role === 'libero' && p.number === draft.opponent?.pending),
    );
    setPreparationSide('overview');
    setStep(scouting ? 3 : 2);
  }

  function backFromOpponentLineup(editor: NonNullable<OppLineupDraft>) {
    setOpponentEditor(editor);
    setOpponentDraft((prev) => ({ ...prev, lineup: editor.lineup }));
    setOpponentPendingLibero(opponentPlayers.find((p) => p.role === 'libero' && p.number === editor.pending));
    setOpponentDirty(true);
    setStep(4);
  }

  function saveOpponentLineup(lineup: OppLineup) {
    setOpponentDraft((prev) => ({ ...prev, lineup }));
    onSaveOpponent(matchId, lineup);
  }

  function backFromOwnLineup(lineup: SetLineup, editor: StartingLineupEditor) {
    setDraftLineup(lineup);
    setOwnLineupEditor(editor);
    setStep(scouting ? 3 : 2);
  }

  function saveOwnLineup(lineup: SetLineup, scoutOpp: boolean) {
    if (!validLineup(lineup, roster) || !onSaveOwn(matchId, lineup, scoutOpp)) return;
    if (!scoutOpp) return;
    setConfirmedOwn(lineup);
    setDraftLineup(lineup);
    setOwnLineupEditor(undefined);
    setStep(5);
  }

  function advanceOwnRoster() {
    if (!canAdvanceOwnRoster) return;
    if (scouting) setStep(3);
    else confirmRosters();
  }

  return {
    step,
    total,
    team,
    pick,
    scouting,
    opponentChoice,
    opponentChoices,
    creatingOpponent,
    preparationSide,
    matchId,
    opponentName,
    manualName,
    newOpponentName,
    date,
    pool,
    roster,
    selected,
    teamRoster,
    teamSaveError,
    opponentDraft,
    opponentEditor,
    opponentPlayers,
    pendingOpponentLibero,
    draftLineup,
    ownLineupEditor,
    nameDraft,
    nameError,
    confirmation,
    canSaveTeam,
    canLineup,
    canGoToRoster: !!team && !!opponentName && validMatchDate(date),
    canAdvanceOwnRoster,
    chooseTeam,
    chooseOpponent,
    setScouting,
    setNewOpponentName,
    setManualOpponent,
    setDate,
    goToRoster,
    advanceOwnRoster,
    confirmRosters,
    saveOpponentTeam,
    updatePlayer,
    addPlayer,
    toggle,
    addOpponentTeamPlayer,
    changeOpponentTeamPlayer,
    removeOpponentTeamPlayer,
    changeOpponentRoster,
    changeName,
    saveName,
    requestClose,
    requestLineupClose,
    cancelConfirmation,
    applyConfirmation,
    backToDetails: () => setStep(1),
    backToOwnRoster: () => setStep(2),
    backFromOpponentLineup,
    saveOpponentLineup,
    backFromOwnLineup,
    saveOwnLineup,
    backFromPreparation,
    pausePreparation: onPause && ((draft: PreparedDraft) => pauseSetup(undefined, undefined, draft)),
    pauseOwnLineup: onPause && ((draft: OwnLineupDraft) => pauseSetup(draft)),
    pauseOpponentLineup: onPause && ((draft: OppLineupDraft) => pauseSetup(undefined, draft)),
  };
}
