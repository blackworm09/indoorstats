import { X } from 'lucide-react';
import { t } from './i18n';
import { useBackdropCancel } from './useBackdropCancel';
import type { CourtState } from './court';
import type { OppCourt } from './opp';
import { ownBench, opponentBench, opponentTiles } from './liveTeamView';
import { COURT_LAYOUT, ROLE_SHORT, type OpponentRosterPlayer, type Player, type TeamSide } from './types';
import { playerLabel } from './utils';

// IDS-87: reach both teams' current lineup from any live scouting step.
// Tapping a player opens the existing sub sheets, so no new event logic lives here.
export function LiveTeamSheet({
  team, onTeam, onClose,
  court, players, roster, used, limit, rallyRunning, onOwnPlayer,
  oppOn, oc, oppRoster, onOppTarget,
}: {
  team: TeamSide;
  onTeam: (team: TeamSide) => void;
  onClose: () => void;
  court: CourtState;
  players: Player[];          // all match players, for stable labels
  roster: Player[];           // active match roster
  used: number;
  limit: number;
  rallyRunning: boolean;
  onOwnPlayer: (playerId: string) => void;
  oppOn: boolean;
  oc: OppCourt;
  oppRoster?: OpponentRosterPlayer[];
  onOppTarget: (target: number | 'libero') => void;
}) {
  const backdrop = useBackdropCancel(onClose);
  const own = team === 'own';
  const labelOf = (p: Player) => playerLabel(p, players.findIndex(x => x.id === p.id));
  const tab = (side: TeamSide, label: string) => {
    const active = team === side;
    const tone = side === 'own' ? 'border-primary text-primary bg-primary/10' : 'border-secondary text-secondary bg-secondary/10';
    return (
      <button type="button" onClick={() => onTeam(side)} aria-pressed={active} data-team-tab={side}
        className={`flex-1 min-h-11 rounded-lg border-[1.5px] font-display font-bold uppercase tracking-[0.1em] text-sm ${active ? tone : 'border-line text-mute'}`}>
        {t(label)}
      </button>
    );
  };

  return (
    <div {...backdrop} className="fixed inset-0 z-[140] flex items-end sm:items-center justify-center bg-black/70" data-live-team={team}>
      <div className="bg-surface border border-line p-5 rounded-t-2xl sm:rounded-2xl w-full max-w-lg shadow-2xl max-h-[90dvh] overflow-y-auto space-y-4">
        <div className="flex items-center gap-2">
          {tab('own', 'Our team')}
          {tab('opponent', 'Their team')}
          <button type="button" onClick={onClose} aria-label={t('Close')}
            className="w-11 h-11 shrink-0 rounded-lg border border-line flex items-center justify-center"><X className="w-5 h-5" /></button>
        </div>

        {own ? (
          <>
            <div className="flex justify-between font-display text-xs font-bold tracking-[0.12em] uppercase text-mute">
              <span>{court.rotation ? `R${court.rotation}` : t('Lineup')}</span>
              <span className={used >= limit ? 'text-bad' : ''}>{t('Subs')} {used}/{limit}</span>
            </div>
            {court.hasLineup ? (
              <>
                <div className="space-y-2.5">
                  {COURT_LAYOUT.map((row, r) => (
                    <div key={r} className={`grid grid-cols-3 gap-2.5 ${r === 1 ? 'pt-2.5 border-t border-dashed border-line' : ''}`}>
                      {row.map(pos => {
                        const id = court.display[pos - 1];
                        const p = players.find(x => x.id === id) ?? null;
                        return (
                          <button key={pos} type="button" disabled={!p} onClick={() => p && onOwnPlayer(p.id)} data-team-slot={pos}
                            className={`h-[68px] rounded-lg flex flex-col items-center justify-center gap-0.5 px-1 ${p?.role === 'libero' ? 'border border-dashed border-mute' : 'border border-line'}`}>
                            <span className="font-display text-[11px] font-semibold tracking-[0.1em] text-mute">P{pos}</span>
                            <span className={`font-display font-bold leading-none truncate max-w-full ${p?.number.trim() ? 'text-[30px]' : 'text-lg uppercase'}`}>
                              {p ? (p.number.trim() || labelOf(p)) : '–'}
                            </span>
                            {p && <span className="font-display text-[11px] font-semibold tracking-[0.1em] text-mute">{t(ROLE_SHORT[p.role])}</span>}
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
                <p className="font-display text-[11px] tracking-[0.08em] uppercase text-mute">
                  {rallyRunning ? t('Subs only between rallies') : t('Tap a player for a sub or an error')}
                </p>
                <Bench title={t('Bench')} items={ownBench(roster, court).map(p => ({ key: p.id, text: `${labelOf(p)} · ${t(ROLE_SHORT[p.role])}` }))} />
              </>
            ) : (
              <p className="text-sm text-mute">{t('No lineup for this set yet.')}</p>
            )}
          </>
        ) : oppOn ? (
          <>
            <div className="flex justify-between font-display text-xs font-bold tracking-[0.12em] uppercase text-mute">
              <span>R{oc.rotation ?? '?'}</span>
            </div>
            <div className="space-y-2.5">
              {COURT_LAYOUT.map((row, r) => (
                <div key={r} className={`grid grid-cols-3 gap-2.5 ${r === 1 ? 'pt-2.5 border-t border-dashed border-line' : ''}`}>
                  {row.map(pos => {
                    const tile = opponentTiles(oc).find(x => x.pos === pos)!;
                    const libero = tile.target === 'libero';
                    return (
                      <button key={pos} type="button" onClick={() => onOppTarget(tile.target)} data-team-opp-slot={pos}
                        className={`h-[68px] rounded-lg flex flex-col items-center justify-center gap-0.5 px-1 ${libero ? 'border border-dashed border-mute' : 'border border-line'}`}>
                        <span className="font-display text-[11px] font-semibold tracking-[0.1em] text-mute">P{pos}</span>
                        <span className="font-display text-[30px] font-bold leading-none">{tile.num || (libero ? 'L' : '?')}</span>
                        <span className="font-display text-[11px] font-semibold tracking-[0.1em] text-mute">{libero ? 'L' : t(tile.role)}</span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
            <p className="font-display text-[11px] tracking-[0.08em] uppercase text-mute">{t('Tap a player for a sub')}</p>
            {oppRoster && <Bench title={t('Bench')} items={opponentBench(oppRoster, oc).map(p => ({ key: p.id, text: [p.number.trim() && `#${p.number.trim()}`, p.name.trim()].filter(Boolean).join(' ') || '–' }))} />}
          </>
        ) : (
          <p className="text-sm text-mute" data-team-opp-off>{t('Opponent scouting is not active in this set.')}</p>
        )}
      </div>
    </div>
  );
}

function Bench({ title, items }: { title: string; items: { key: string; text: string }[] }) {
  return (
    <div>
      <div className="font-display text-xs font-bold tracking-[0.14em] uppercase text-mute mb-1.5">{title}</div>
      {items.length === 0 ? <p className="text-sm text-mute">–</p> : (
        <ul className="flex flex-wrap gap-1.5" data-team-bench>
          {items.map(i => <li key={i.key} className="px-2.5 py-1 rounded-md border border-line text-sm">{i.text}</li>)}
        </ul>
      )}
    </div>
  );
}
