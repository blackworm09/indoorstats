import { useRef, useState } from 'react';
import { X } from 'lucide-react';
import { t } from './i18n';
import { OppLiberoSheet } from './OpponentLiveDialogs';
import { OpponentChangeSheet } from './OpponentChangeSheet';
import { RosterEditor, buttonClass } from './RosterEditor';
import { opponentCourtRole } from './opponentRoster';
import { newId } from './storage';
import type { OppCourt } from './opp';
import type { MatchEvent, OpponentRosterPlayer, OppLibero, Player } from './types';

export function OpponentTeamOverview({ court, roster, opponentName, setNum, onChangeRoster, onAddPlayer,
  onOppEvent, onClose }: {
  court: OppCourt;
  roster: OpponentRosterPlayer[];
  opponentName: string;
  setNum: number;
  onChangeRoster: (roster: OpponentRosterPlayer[]) => void;
  onAddPlayer: (player: OpponentRosterPlayer) => boolean;
  onOppEvent: (event: MatchEvent) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDivElement>(null);
  const [subSlot, setSubSlot] = useState<number | null>(null);
  const [liberoOpen, setLiberoOpen] = useState(false);
  const onCourtNumbers = new Set(court.nums.filter(number => number && number !== '?'));

  function changePlayer(player: Player) {
    onChangeRoster(roster.map(existing => existing.id === player.id
      ? { id: existing.id, name: player.name, number: player.number, role: player.role }
      : existing));
  }

  return (
    <>
      <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/80 sm:items-center"
        onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
        <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby="opponent-team-overview-title" tabIndex={-1}
          className="bg-surface text-ink border border-line rounded-t-2xl sm:rounded-2xl w-full max-w-5xl max-h-[96dvh] overflow-y-auto"
          data-opponent-team-overview>
          <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-line bg-surface p-4">
            <h2 id="opponent-team-overview-title" className="font-display text-2xl font-bold uppercase text-secondary">
              {opponentName || t('Opponent')} · {t('Team overview')}
            </h2>
            <button type="button" onClick={onClose} aria-label={t('Close')} className={`${buttonClass} shrink-0 !px-3`}>
              <X aria-hidden="true" className="mx-auto size-5" />
            </button>
          </header>
          <div className="grid gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
            <div className="min-w-0">
              {roster.length === 0 && <p role="status" className="mb-3 text-sm text-mute">
                {t('No opponent roster is available for this match.')}
              </p>}
              <RosterEditor players={roster} onChange={changePlayer} opponent
                onCourtNumbers={onCourtNumbers} />
            </div>
            <aside className="space-y-4 border-t border-line pt-4 lg:border-l lg:border-t-0 lg:pl-4 lg:pt-0">
              {court.has ? (
                <>
                  <div className="grid grid-cols-3 gap-2">
                    {court.posSlot.map((slot, position) => (
                      <button key={slot} disabled={roster.length === 0} onClick={() => setSubSlot(slot)}
                        className="h-16 rounded-lg border border-line px-2 text-left disabled:opacity-40">
                        <span className="block font-display text-[10px] tracking-[0.1em] text-mute">P{position + 1}</span>
                        <span className="block font-display text-xl font-bold text-secondary">#{court.nums[slot] || '?'}</span>
                      </button>
                    ))}
                  </div>
                  <button type="button" disabled={roster.length === 0} onClick={() => setLiberoOpen(true)}
                    className={`${buttonClass} w-full border-secondary text-secondary`}>
                    {t('Libero')}
                  </button>
                </>
              ) : (
                <p role="status" className="text-sm text-mute">{t('No opponent lineup is set for this set.')}</p>
              )}
            </aside>
          </div>
        </div>
      </div>
      {subSlot !== null && (
        <OpponentChangeSheet court={court} roster={roster} target={subSlot} opponentName={opponentName}
          onAdd={onAddPlayer} onClose={() => setSubSlot(null)}
          onPick={(player, target) => {
            if (target === 'libero') return;
            const role = opponentCourtRole(player);
            if (!role) return;
            onOppEvent({ id: newId('e'), set: setNum, kind: 'oppSub', slot: target, num: player.number, role, timestamp: Date.now() });
            setSubSlot(null);
          }} />
      )}
      {liberoOpen && (
        <OppLiberoSheet c={court} roster={roster} onClose={() => setLiberoOpen(false)}
          onDone={(libero: OppLibero) => {
            onOppEvent({ id: newId('e'), set: setNum, kind: 'oppLibero', libero, timestamp: Date.now() });
            setLiberoOpen(false);
          }} />
      )}
    </>
  );
}
