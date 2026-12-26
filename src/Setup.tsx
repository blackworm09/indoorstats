import { t } from './i18n';
import { useLayoutEffect, useRef } from 'react';
import { ChevronDown } from 'lucide-react';
import type { Team } from './types';
import { buttonClass, inputClass, MatchRosterLimitNotice, primaryClass, RosterEditor } from './RosterEditor';
import { LineupSheet } from './Lineup';
import { PreparedLineups } from './PreparedLineups';
import { emptyStartingLineup } from './court';
import { OpponentMatchRoster } from './OpponentRosterEditor';
import { OppLineupSheet } from './OppViews';
import { emptyOppLibero, emptyOppLineup } from './opp';
import { useRosterDialogFocus } from './rosterDialogFocus';
import { useBackdropCancel } from './useBackdropCancel';
import { MatchHomeButton, SetupActionBar, SetupCancelButton, SetupLink } from './SetupActionBar';
import { MatchFields, opponentInputClass } from './MatchFields';
import { TopBar } from './SetupTopBar';
import { NEW_OPPONENT, useSetupController, type SetupProps } from './useSetupController';

function teamChoiceLabel(team: Team, choices: Team[]) {
  const name = team.name || t('Team');
  const namesakes = choices.filter((option) => (option.name || t('Team')) === name);
  return namesakes.length > 1 ? `${name} (${namesakes.indexOf(team) + 1})` : name;
}

// IDS-134 R3: both choices share the same native control and team-specific accent.
function TeamSelect({
  side,
  value,
  onChange,
  children,
}: {
  side: 'own' | 'opponent';
  value: string;
  onChange: (value: string) => void;
  children: React.ReactNode;
}) {
  return (
    <label className="grid min-w-0 gap-1">
      <span>{t(side === 'own' ? 'Own team' : 'Opponent')}</span>
      <span className="relative min-w-0">
        <select
          value={value}
          onChange={(event) => onChange(event.currentTarget.value)}
          data-team-select={side}
          data-selected={!!value}
          className="setup-team-select min-h-11 w-full min-w-0 cursor-pointer appearance-none rounded-lg border bg-card py-2 pl-3 pr-10 font-display text-base font-semibold"
        >
          <option value="" disabled={side === 'own'}>
            {t('Select a team')}
          </option>
          {children}
        </select>
        <ChevronDown
          aria-hidden="true"
          className={`pointer-events-none absolute right-3 top-1/2 size-5 -translate-y-1/2 ${side === 'own' ? 'text-primary' : 'text-secondary'}`}
        />
      </span>
    </label>
  );
}

export function Setup(props: SetupProps) {
  const { teams, onPause } = props;
  const {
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
    canGoToRoster,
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
    backToDetails,
    backToOwnRoster,
    backFromOpponentLineup,
    saveOpponentLineup,
    backFromOwnLineup,
    saveOwnLineup,
    pauseOwnLineup,
    pauseOpponentLineup,
    backFromPreparation,
    pausePreparation,
  } = useSetupController(props);
  const confirmDialog = useRosterDialogFocus(confirmation !== null);
  const confirmBackdrop = useBackdropCancel(cancelConfirmation);
  const opponentDialog = useRosterDialogFocus(scouting && ((step === 3 && !creatingOpponent) || step === 5));
  const teamRosterHeading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    if (step === 3 && creatingOpponent) teamRosterHeading.current?.focus();
  }, [step, creatingOpponent]);
  const teamName = team?.name || t('Team');
  const headerAction = onPause ? (
    <MatchHomeButton onHome={requestClose} />
  ) : (
    <SetupCancelButton onClose={requestClose} />
  );

  let screen;
  // IDS-134 R2: confirm both match rosters before editing either starting lineup.
  if (step === 3 && creatingOpponent) {
    screen = (
      <div className="h-full flex flex-col bg-background text-ink" data-opponent-team-roster>
        <TopBar right={headerAction} />
        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:px-8">
          <div className="max-w-3xl mx-auto space-y-4">
            <h1
              ref={teamRosterHeading}
              tabIndex={-1}
              className="font-display text-3xl font-bold uppercase text-secondary break-words"
            >
              3/5 · {t('Team roster')} · {opponentName}
            </h1>
            <p className="text-mute">{t('Save the full team roster before selecting players for this match.')}</p>
            <RosterEditor
              players={teamRoster}
              opponent
              addBelowList
              onAdd={addOpponentTeamPlayer}
              onChange={changeOpponentTeamPlayer}
              onRemove={removeOpponentTeamPlayer}
            />
          </div>
        </div>
        <SetupActionBar
          notice={
            teamSaveError && (
              <p role="alert" className="text-sm text-bad">
                {t(
                  'Changes could not be saved on this device. Check available storage or reload if another tab changed the data.',
                )}
              </p>
            )
          }
          navigation={{
            back: (
              <SetupLink target="Own match roster" direction="back" onClick={backToOwnRoster} className={buttonClass} />
            ),
          }}
        >
          <button onClick={saveOpponentTeam} disabled={!canSaveTeam} className={primaryClass}>
            {t('Save team')}
          </button>
        </SetupActionBar>
      </div>
    );
  } else if (step === 3 && scouting) {
    screen = (
      <div
        ref={opponentDialog}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        aria-label={`${t('Opponent match roster')} · ${opponentName}`}
      >
        <OpponentMatchRoster
          draft={opponentDraft}
          opponentName={opponentName}
          onClose={requestClose}
          onHome={onPause && requestClose}
          onChange={changeOpponentRoster}
          setup={{ onBack: backToOwnRoster, ownTeamName: teamName }}
          onNext={confirmRosters}
        />
      </div>
    );
  } else if (
    props.preparedState?.matchId === matchId &&
    props.onCompletePreparation &&
    team &&
    (step === 5 || step === 4 || (step === 3 && !scouting))
  ) {
    const state = props.preparedState;
    screen = (
      <PreparedLineups
        key={state.matchId}
        state={state}
        initial={{
          side: preparationSide,
          own: draftLineup && ownLineupEditor ? { lineup: draftLineup, editor: ownLineupEditor } : undefined,
          opponent: opponentEditor,
        }}
        onSaveOwn={props.onSaveOwn}
        onSaveOpponent={props.onSaveOpponent}
        onSaveOpponentStart={props.onSaveOpponentStart}
        onComplete={props.onCompletePreparation}
        onPause={pausePreparation}
        onClose={props.onClose}
        backToRoster={
          !state.oppLineups?.[1]
            ? {
                label: scouting ? 'Opponent match roster' : 'Own match roster',
                onBack: backFromPreparation,
              }
            : undefined
        }
      />
    );
  } else if (step === 5 && team && draftLineup) {
    const title = `${t('Opponent starting lineup')} · ${opponentName}`;
    screen = (
      <div ref={opponentDialog} role="dialog" aria-modal="true" tabIndex={-1} aria-label={title}>
        <OppLineupSheet
          setNum={1}
          initial={opponentDraft.lineup ?? { ...emptyOppLineup(), libero: emptyOppLibero() }}
          roster={opponentPlayers}
          setupTitle={`5/5 · ${title}`}
          backLabel="Own starting lineup"
          backTeamName={teamName}
          initialPendingLibero={pendingOpponentLibero}
          onClose={requestLineupClose}
          editor={opponentEditor}
          onPause={pauseOpponentLineup}
          onBackToRoster={backFromOpponentLineup}
          onSave={saveOpponentLineup}
        />
      </div>
    );
  } else if ((step === 3 || step === 4) && team) {
    const initial = draftLineup ?? emptyStartingLineup();
    screen = (
      <LineupSheet
        players={roster}
        setNum={1}
        initial={initial}
        onClose={requestLineupClose}
        onPause={pauseOwnLineup}
        setup={{ teamName, total, nextOpponent: scouting ? opponentName : undefined, editor: ownLineupEditor }}
        onBackToRoster={backFromOwnLineup}
        onSave={saveOwnLineup}
      />
    );
  } else
    screen = (
      <div className="h-full flex flex-col bg-background text-ink font-sans" data-setup>
        <TopBar right={headerAction} />
        <header className="shrink-0 border-b border-line bg-background">
          <div className="max-w-4xl mx-auto px-5 py-3 space-y-2">
            <h1 className="font-display text-3xl font-bold uppercase">
              {step}/{total} · {t(step === 1 ? 'Match details' : 'Own match roster')}
            </h1>
            {step === 2 && team && (
              <>
                <input
                  aria-label={t('Team name')}
                  value={nameDraft ?? team.name}
                  placeholder={t('Team')}
                  onChange={(e) => changeName(e.target.value)}
                  onBlur={(e) => saveName(e.currentTarget.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      e.currentTarget.blur();
                    }
                  }}
                  aria-invalid={!!nameError}
                  aria-describedby={nameError ? 'setup-name-error' : undefined}
                  className={`${inputClass} w-full max-w-lg text-primary font-bold`}
                />
                {nameError && (
                  <p id="setup-name-error" role="alert" className="text-sm text-bad">
                    {t(nameError)}
                  </p>
                )}
              </>
            )}
          </div>
        </header>
        <div className="flex-1 min-h-0 overflow-y-auto">
          <div className="max-w-4xl mx-auto px-5 py-5 flex flex-col gap-5">
            {step === 1 ? (
              <>
                <TeamSelect side="own" value={pick} onChange={chooseTeam}>
                  {teams.map((option) => (
                    <option key={option.id} value={option.id}>
                      {teamChoiceLabel(option, teams)}
                    </option>
                  ))}
                </TeamSelect>
                <label className="flex min-h-11 items-center gap-2 text-secondary">
                  <input
                    type="checkbox"
                    className="size-5 accent-secondary"
                    checked={scouting}
                    onChange={(e) => setScouting(e.currentTarget.checked)}
                  />
                  {t('Scout opponent')}
                </label>
                {scouting && (
                  <>
                    <TeamSelect side="opponent" value={opponentChoice} onChange={chooseOpponent}>
                      {opponentChoices.map((option) => (
                        <option key={option.id} value={`team:${option.id}`}>
                          {teamChoiceLabel(option, teams)}
                        </option>
                      ))}
                      <option value={NEW_OPPONENT}>{t('Create a team')}</option>
                    </TeamSelect>
                    {creatingOpponent && (
                      <label className="grid gap-1">
                        <span>{t('New team name')}</span>
                        <input
                          value={newOpponentName}
                          onChange={(e) => setNewOpponentName(e.currentTarget.value)}
                          className={opponentInputClass}
                          required
                        />
                      </label>
                    )}
                  </>
                )}
                <MatchFields
                  opponent={manualName}
                  date={date}
                  setOpponent={setManualOpponent}
                  setDate={setDate}
                  hideOpponent={scouting}
                  setup
                />
              </>
            ) : (
              <>
                <RosterEditor
                  players={pool}
                  onChange={updatePlayer}
                  onAdd={addPlayer}
                  selected={selected}
                  onToggle={toggle}
                  checkboxList
                  toggleOnRowTap
                  addBelowList
                />
                {!canLineup && (
                  <p className="text-mute">{t('Select at least six non-libero players for the lineup.')}</p>
                )}
              </>
            )}
          </div>
        </div>
        {step === 1 ? (
          <SetupActionBar navigation={{}}>
            <SetupLink
              target="Own match roster"
              direction="forward"
              onClick={goToRoster}
              disabled={!canGoToRoster}
              teamName={teamName}
              data-setup-go
              className={primaryClass}
            />
          </SetupActionBar>
        ) : (
          <SetupActionBar
            notice={<MatchRosterLimitNotice count={roster.length} own />}
            navigation={{
              back: (
                <SetupLink target="Match details" direction="back" onClick={backToDetails} className={buttonClass} />
              ),
            }}
          >
            <SetupLink
              target={creatingOpponent ? 'Team roster' : scouting ? 'Opponent match roster' : 'Own starting lineup'}
              direction="forward"
              teamName={creatingOpponent || scouting ? opponentName : teamName}
              onClick={advanceOwnRoster}
              disabled={!canAdvanceOwnRoster}
              className={primaryClass}
            />
          </SetupActionBar>
        )}
      </div>
    );
  return (
    <>
      <div className="h-full" inert={!!confirmation}>
        {screen}
      </div>
      {confirmation && (
        <div {...confirmBackdrop} className="fixed inset-0 z-[145] bg-black/80 text-ink grid place-items-center p-5">
          <div
            ref={confirmDialog}
            role="dialog"
            aria-modal="true"
            tabIndex={-1}
            aria-labelledby="setup-confirmation-title"
            className="bg-card rounded-xl border border-line p-5 space-y-3"
          >
            <p id="setup-confirmation-title">{t(confirmation.message)}</p>
            <div className="flex flex-wrap gap-2">
              <button className={buttonClass} onClick={cancelConfirmation}>
                {t('Cancel')}
              </button>
              <button className={primaryClass} onClick={applyConfirmation}>
                {t(confirmation.label)}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
