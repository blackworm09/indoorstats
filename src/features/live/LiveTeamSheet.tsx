import { courtRow, tileBase } from '../../shared/ui/courtStyles';
import { useRosterDialogFocus } from '../../shared/ui/rosterDialogFocus';
import { responsiveBackdrop, teamPanel } from '../../shared/ui/overlayStyles';
import { buttonClass, iconButton } from '../../shared/ui/buttonStyles';
import { useRef, useState, type ReactNode } from 'react';
import { Users, X } from 'lucide-react';
import { t } from '../../shared/i18n/i18n';
import { useBackdropCancel } from '../../shared/ui/useBackdropCancel';
import type { CourtState } from '../../domain/lineup/court';
import type { OppCourt } from '../../domain/lineup/opponentCourt';
import { LiberoPicker, liberoChoices, type LiberoTarget } from '../lineup/LiberoPicker';
import { toggleLiberoReplaceByRow, toggleReplacedSlotByRow } from '../../domain/lineup/liberoSelection';
import { Bench } from './Bench';
import { RotationPicker } from './OpponentLightRotation';
import {
  ownBench,
  ownSubOptions,
  opponentBench,
  opponentSubOptions,
  opponentTiles,
  type LegalOpponent,
} from './liveTeamView';
import { Keypad, RoleChips } from '../lineup/OpponentEditorControls';
import { SubCount, SubLimitNotice } from './SubCount';
import {
  COURT_LAYOUT,
  ROLE_SHORT,
  type OppLibero,
  type OpponentRosterPlayer,
  type OppRole,
  type Player,
  type TeamSide,
} from '../../contracts/lineup';
import { type LiberoEvent } from '../../contracts/events';
import { playerLabel } from '../../shared/formatting/playerStats';

function outgoingPlayer(
  players: readonly Pick<OpponentRosterPlayer, 'id' | 'role'>[],
  id: string,
  outId: string | null,
  subFor: string | null,
) {
  return players.find((p) => p.id === id)?.role === 'libero' ? outId : subFor;
}
function correctionTarget(slot: Target, libero: string) {
  return slot === 'libero' ? libero : slot;
}
export function eligibleCorrection(
  p: Pick<OpponentRosterPlayer, 'role' | 'number'>,
  target: Target,
  used: ReadonlySet<string>,
  covered?: string,
) {
  return p.role === 'libero' ? target === 'libero' && !used.has(p.number) : target !== 'libero' || p.number !== covered;
}
export function replacementSlot(target: Target, role: OpponentRosterPlayer['role'], covered: OppCourt['covered']) {
  return target === 'libero' && role !== 'libero' && typeof covered === 'number' ? covered : target;
}
type Target = number | 'libero';
type Picked<T> = { key: T; fix: boolean } | null;

const byNumber = (targets: LiberoTarget[]) =>
  [...targets].sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));

// IDS-87: one team's current lineup from any live scouting step, opened from that team's button beside the score.
// Tap a court player, then a bench player: a sub. Hold a court player instead: a fix, so whoever comes next was really
// there. It never counts and allows any player. Libero changes sit below. No further sheets open on top.
export function LiveTeamSheet({
  team,
  onClose,
  onRoster,
  ...props
}: {
  team: TeamSide;
  onClose: () => void;
  onRoster?: () => void;
} & OwnTeamProps &
  OpponentTeamProps) {
  const dialog = useRosterDialogFocus();
  const backdrop = useBackdropCancel(onClose);
  const own = team === 'own';
  return (
    <div {...backdrop} className={responsiveBackdrop} data-live-team={team}>
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        aria-label={t(own ? 'Us' : 'Them')}
        className={`${teamPanel} space-y-4`}
      >
        <div className="flex items-center justify-between gap-2">
          {onRoster ? (
            <button
              type="button"
              onClick={onRoster}
              data-team-roster
              className={`${buttonClass} inline-flex items-center gap-2 tracking-widest text-sm ${own ? 'text-primary' : 'text-secondary'}`}
            >
              <Users aria-hidden="true" className="w-4 h-4" /> {t('Team Roster')}
            </button>
          ) : (
            <span />
          )}
          <button type="button" onClick={onClose} aria-label={t('Close')} className={iconButton}>
            <X className="w-5 h-5" />
          </button>
        </div>
        {own ? <OwnTeam {...props} /> : <OpponentTeam {...props} />}
      </div>
    </div>
  );
}

interface OwnTeamProps {
  court: CourtState;
  players: Player[]; // all match players, for stable labels
  roster: Player[]; // active match roster
  used: number;
  limit: number;
  rallyRunning: boolean;
  legalFor: (outId: string) => string[];
  onSub: (inId: string, outId: string) => void;
  onLibero: (next: Pick<LiberoEvent, 'liberoId' | 'libero2Id' | 'replaces'>) => void;
  returnFor: (outId: string) => string | null; // the only player who may come back for her
  usedLiberos: ReadonlySet<string>;
  suggestLibero: boolean; // false once a libero was set or removed in this set
  onFix: (a: string, b: string) => void;
}

function OwnTeam({
  court,
  players,
  roster,
  used,
  limit,
  rallyRunning,
  legalFor,
  onSub,
  onLibero,
  returnFor,
  usedLiberos,
  suggestLibero,
  onFix,
}: OwnTeamProps) {
  const [picked, setPicked] = useState<Picked<string>>(null);
  if (!court.hasLineup) return <p className="text-sm text-mute">{t('No lineup for this set yet.')}</p>;
  // A player who left the court cannot stay selected.
  const outId = !rallyRunning && picked && court.display.includes(picked.key) ? picked.key : null;
  const fixing = !!outId && !!picked?.fix;
  const labelOf = (p: Player) =>
    playerLabel(
      p,
      players.findIndex((x) => x.id === p.id),
    );
  const bench = ownBench(roster, court);
  const options = ownSubOptions({ court, roster, outId, legalFor, returnFor });
  const { subFor, onLibero: onLiberoTile } = options;
  const covered = players.find((p) => p.id === court.covered);
  const eligible = fixing
    ? bench
        .filter((p) =>
          p.role === 'libero' ? onLiberoTile && !usedLiberos.has(p.id) : p.id !== court.covered || !onLiberoTile,
        )
        .map((p) => p.id)
    : options.eligible;

  const [rec = '', def = ''] = court.liberoIds ?? [];
  // Keep whom the libero replaces. A first libero comes in for the middles, like in the starting lineup.
  const replaced = court.liberoReplaces.length
    ? court.liberoReplaces
    : court.positions
        .filter((id): id is string => !!id && players.find((p) => p.id === id)?.role === 'middle')
        .slice(0, 2);

  return (
    <>
      <Line left={court.rotation ? `R${court.rotation}` : t('Lineup')} right={<SubCount used={used} limit={limit} />} />
      <SubLimitNotice used={used} limit={limit} />
      <Court>
        {(pos) => {
          const p = players.find((x) => x.id === court.display[pos - 1]) ?? null;
          return (
            <Tile
              key={pos}
              team="own"
              pos={pos}
              main={p ? p.number.trim() || labelOf(p) : '–'}
              isNumber={!!p?.number.trim()}
              role={
                p
                  ? `${t(ROLE_SHORT[p.role])}${p.role === 'libero' && covered ? ` · #${covered.number.trim() || '?'}` : ''}`
                  : ''
              }
              libero={p?.role === 'libero'}
              selected={!!p && p.id === outId}
              fixing={fixing}
              disabled={!p || rallyRunning}
              onHold={() => p && setPicked({ key: p.id, fix: true })}
              onTap={() => {
                if (!p) return;
                const other = p.role === 'libero' ? court.covered : p.id;
                if (p.id === outId) setPicked(null);
                else if (fixing && subFor && other) {
                  onFix(subFor, other);
                  setPicked(null);
                } else setPicked({ key: p.id, fix: false });
              }}
            />
          );
        }}
      </Court>
      <Bench
        team="own"
        active={!!outId}
        preselected={fixing ? null : options.returning}
        note={
          rallyRunning
            ? t('Subs only between rallies')
            : !outId
              ? t('Hold a player to fix the lineup')
              : fixing
                ? t('Fix, not a sub')
                : !eligible.length
                  ? t('No legal sub.')
                  : onLiberoTile && covered
                    ? t('Sub for {player}', {
                        player: `#${covered.number.trim() || '?'} ${covered.name.trim()}`.trim(),
                      })
                    : null
        }
        items={bench.map((p) => ({
          key: p.id,
          text: `${p.number.trim() ? `#${p.number.trim()} ` : ''}${p.name.trim() || (p.number.trim() ? '' : labelOf(p))}`.trim(),
          role: t(ROLE_SHORT[p.role]),
          eligible: eligible.includes(p.id),
        }))}
        onPick={(inId) => {
          const from = outgoingPlayer(players, inId, outId, subFor);
          if (!from) return;
          if (fixing) onFix(from, inId);
          else onSub(inId, from);
          setPicked(null);
        }}
      />
      <LiberoPicker
        team="own"
        blocked={rallyRunning}
        choices={liberoChoices(roster, 'id')}
        current={{ mode: def ? 'two' : rec ? 'one' : 'none', rec, def }}
        rests={court.liberoRests}
        targets={byNumber(
          court.positions.flatMap((id) => {
            const p = players.find((x) => x.id === id);
            return p ? [{ key: p.id, label: `#${p.number.trim() || '?'}`, role: t(ROLE_SHORT[p.role]) }] : [];
          }),
        )}
        replaces={replaced}
        toggleTarget={(ids, id) => toggleLiberoReplaceByRow(ids, court.positions, id)}
        suggest={suggestLibero}
        onApply={(next, replaces) =>
          onLibero({ liberoId: next.rec || null, libero2Id: next.def || null, replaces: next.rec ? replaces : [] })
        }
      />
    </>
  );
}

interface OpponentTeamProps {
  oppOn: boolean;
  oc: OppCourt;
  oppRoster?: OpponentRosterPlayer[];
  legalOpp: LegalOpponent;
  light: { rotation: number | null; onRotation: (rotation: number | null) => void; doubleSwitch: ReactNode }; // opponent without scouting
  onOppPick: (player: OpponentRosterPlayer, target: Target) => void;
  onOppNumber: (slot: number, num: string, role: OppRole, fix: boolean) => void;
  onOppLibero: (libero: OppLibero) => void;
  onOppLiberoNumber: () => void; // opponents without a roster: type the numbers
  oppUsedLiberos: ReadonlySet<string>;
  suggestOppLibero: boolean;
  onOppFix: (a: number | string, b: number | string) => void;
}

function OpponentTeam({
  rallyRunning,
  legalOpp,
  light,
  oppOn,
  oc,
  oppRoster,
  onOppPick,
  onOppNumber,
  onOppLibero,
  onOppLiberoNumber,
  oppUsedLiberos,
  suggestOppLibero,
  onOppFix,
}: OpponentTeamProps & { rallyRunning: boolean }) {
  const [picked, setPicked] = useState<Picked<Target>>(null);
  // Without scouting only their rotation matters: set it, or enter a double switch.
  if (!oppOn)
    return (
      <div className="space-y-3" data-team-opp-off>
        <span className="font-display text-xs font-bold uppercase tracking-display text-mute">{t('Rotation')}</span>
        <RotationPicker value={light.rotation} onPick={light.onRotation} label={t('Rotation')} />
        {light.doubleSwitch && <div className="flex">{light.doubleSwitch}</div>}
      </div>
    );
  const tiles = opponentTiles(oc);
  const target = picked && tiles.some((tile) => tile.target === picked.key) ? picked.key : null;
  const fixing = target !== null && !!picked?.fix;
  const fixSlot = target === 'libero' ? (oc.covered ?? null) : target; // who a court player is corrected for
  const oppReplaces = oc.libero.replaces.length
    ? oc.libero.replaces
    : oc.roles.flatMap((role, slot) => (role === 'MB' ? [slot] : [])).slice(0, 2);
  const bench = oppRoster ? opponentBench(oppRoster, oc) : [];
  const options = opponentSubOptions(oc, oppRoster ?? [], target, legalOpp);
  const eligible =
    !oppRoster || target === null
      ? []
      : fixing
        ? bench.filter((p) => eligibleCorrection(p, target, oppUsedLiberos, oc.nums[fixSlot ?? -1])).map((p) => p.id)
        : options.eligible;
  const covered = typeof oc.covered === 'number' ? `#${oc.nums[oc.covered]}` : '';
  return (
    <>
      <Line left={`R${oc.rotation ?? '?'}`} />
      <Court>
        {(pos) => {
          const tile = tiles.find((x) => x.pos === pos)!;
          const libero = tile.target === 'libero';
          return (
            <Tile
              key={pos}
              team="opponent"
              pos={pos}
              main={tile.num || (libero ? 'L' : '?')}
              isNumber
              role={libero ? `L${covered && ` · ${covered}`}` : t(tile.role)}
              libero={libero}
              selected={tile.target === target}
              fixing={fixing}
              disabled={libero && !oppRoster}
              onHold={() => !rallyRunning && oppRoster && setPicked({ key: tile.target, fix: true })}
              onTap={() => {
                const other = libero ? oc.covered : tile.target;
                if (tile.target === target) setPicked(null);
                else if (fixing && typeof fixSlot === 'number' && typeof other === 'number') {
                  onOppFix(fixSlot, other);
                  setPicked(null);
                } else setPicked({ key: tile.target, fix: false });
              }}
            />
          );
        }}
      </Court>
      {oppRoster ? (
        <Bench
          team="opponent"
          active={target !== null}
          preselected={fixing ? null : options.returning}
          note={
            target === null
              ? t('Hold a player to fix the lineup')
              : fixing
                ? t('Fix, not a sub')
                : !eligible.length
                  ? t('No eligible opponent player on the bench.')
                  : target === 'libero' && covered
                    ? t('Sub for {player}', { player: covered })
                    : null
          }
          items={bench.map((p) => ({
            key: p.id,
            text: [p.number.trim() && `#${p.number.trim()}`, p.name.trim()].filter(Boolean).join(' ') || '–',
            role: t(ROLE_SHORT[p.role]),
            eligible: eligible.includes(p.id),
          }))}
          onPick={(id) => {
            const player = bench.find((p) => p.id === id);
            if (!player || target === null) return;
            const slot = replacementSlot(target, player.role, oc.covered);
            if (fixing) onOppFix(correctionTarget(slot, oc.liberoNum), player.id);
            else onOppPick(player, slot);
            setPicked(null);
          }}
        />
      ) : (
        typeof target === 'number' && (
          <NumberEntry
            key={target}
            role={oc.roles[target]}
            onDone={(num, role) => {
              onOppNumber(target, num, role, oc.nums[target] === '?');
              setPicked(null);
            }}
          />
        )
      )}
      {oppRoster ? (
        <LiberoPicker
          team="opponent"
          choices={liberoChoices(oppRoster, 'number')}
          current={{
            mode: oc.libero.mode,
            rec: oc.libero.mode === 'none' ? '' : oc.libero.rec,
            def: oc.libero.mode === 'two' ? oc.libero.def : '',
          }}
          rests={oc.liberoRests}
          targets={byNumber(oc.nums.map((n, slot) => ({ key: String(slot), label: `#${n}`, role: t(oc.roles[slot]) })))}
          replaces={oppReplaces.map(String)}
          toggleTarget={(slots, slot) =>
            toggleReplacedSlotByRow(
              slots.map((s) => oc.posSlot.indexOf(Number(s))),
              oc.posSlot.indexOf(Number(slot)),
            ).map((pos) => String(oc.posSlot[pos]))
          }
          suggest={suggestOppLibero}
          onApply={(next, replaces) => onOppLibero({ ...next, replaces: replaces.map(Number) })}
        />
      ) : (
        <button
          type="button"
          onClick={onOppLiberoNumber}
          data-team-libero
          className={`${buttonClass} w-full text-left`}
        >
          {t('Libero')}{' '}
          <span className="text-mute">
            {oc.libero.mode === 'none'
              ? '–'
              : [oc.libero.rec, oc.libero.mode === 'two' && oc.libero.def]
                  .filter(Boolean)
                  .map((n) => `#${n}`)
                  .join(' · ')}
          </span>
        </button>
      )}
    </>
  );
}

// Opponents scouted by number only have no bench: type the number coming in.
function NumberEntry({ role: initial, onDone }: { role: OppRole; onDone: (num: string, role: OppRole) => void }) {
  const [role, setRole] = useState(initial);
  const [num, setNum] = useState('');
  return (
    <div className="space-y-3" data-team-number>
      <RoleChips value={role} onPick={setRole} />
      <div className="max-w-[300px]">
        <Keypad value={num} onChange={setNum} okLabel="OK" onOk={() => onDone(num, role)} />
      </div>
    </div>
  );
}

function Line({ left, right }: { left: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex items-center justify-between font-display text-xs font-bold tracking-display uppercase text-mute">
      <span>{left}</span>
      {right}
    </div>
  );
}

function Court({ children }: { children: (pos: number) => ReactNode }) {
  return (
    <div className="space-y-2.5">
      {COURT_LAYOUT.map((row, r) => (
        <div key={row.includes(3) ? 'front' : 'back'} className={courtRow(r)}>
          {row.map(children)}
        </div>
      ))}
    </div>
  );
}

function Tile({
  team,
  pos,
  main,
  isNumber,
  role,
  libero,
  selected,
  fixing,
  disabled,
  onTap,
  onHold,
}: {
  team: TeamSide;
  pos: number;
  main: string;
  isNumber: boolean;
  role: string;
  libero: boolean;
  selected: boolean;
  fixing: boolean;
  disabled: boolean;
  onTap: () => void;
  onHold: () => void;
}) {
  // Same hold as on the live court: touch browsers cancel the pointer during a hold, so only moving or lifting stops it.
  const timer = useRef<number | undefined>(undefined);
  const origin = useRef<{ x: number; y: number } | null>(null);
  const held = useRef(false);
  const stop = () => {
    window.clearTimeout(timer.current);
    origin.current = null;
  };
  const hold = () => {
    if (held.current || disabled) return;
    held.current = true;
    window.clearTimeout(timer.current);
    onHold();
  };
  const own = team === 'own';
  // Outline = selected for a sub. Filled = selected for a fix.
  const look =
    selected && fixing
      ? own
        ? 'border-2 border-primary bg-primary text-background'
        : 'border-2 border-secondary bg-secondary text-background'
      : selected
        ? own
          ? 'border-2 border-primary bg-primary/10'
          : 'border-2 border-secondary bg-secondary/10'
        : libero
          ? 'border border-dashed border-mute'
          : 'border border-line';
  const small = `font-display text-caption font-semibold tracking-widest ${selected && fixing ? '' : 'text-mute'}`;
  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={selected}
      onPointerDown={(e) => {
        held.current = false;
        origin.current = { x: e.clientX, y: e.clientY };
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(hold, 450);
      }}
      onPointerMove={(e) => {
        const o = origin.current;
        if (o && Math.hypot(e.clientX - o.x, e.clientY - o.y) > 12) stop();
      }}
      onPointerUp={stop}
      onContextMenu={(e) => {
        e.preventDefault();
        if (origin.current) hold();
      }}
      onClick={() => {
        if (!held.current) onTap();
        held.current = false;
      }}
      style={{ WebkitTouchCallout: 'none', touchAction: 'manipulation' }}
      {...(own ? { 'data-team-slot': pos } : { 'data-team-opp-slot': pos })}
      data-fixing={selected && fixing ? '1' : undefined}
      className={`h-[68px] ${tileBase} select-none ${look}`}
    >
      <span className={small}>P{pos}</span>
      <span
        className={`font-display font-bold leading-none truncate max-w-full ${isNumber ? 'text-[30px]' : 'text-lg uppercase'}`}
      >
        {main}
      </span>
      {role && <span className={small}>{role}</span>}
    </button>
  );
}
