import { useRef } from 'react';
import { motion } from 'motion/react';
import { X } from 'lucide-react';
import { t } from './i18n';
import { MatchHomeButton } from './SetupActionBar';
import { InfoDot } from './shared/ui/InfoDot';
import { TONE_BORDER, TONE_CLASS } from './shared/ui/ratingScales';
import { ROLE_SHORT, type Player } from './types';
import { playerLabel } from './utils';

function Sheet({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  // Lifting the finger after a long press sends a tap that would land on the backdrop: ignore taps right after opening
  const openedAt = useRef(Date.now());
  return (
    <div className="fixed inset-0 z-[150] flex items-end sm:items-center justify-center bg-black/70"
      onClick={() => { if (Date.now() - openedAt.current > 500) onClose(); }}>
      <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }} transition={{ duration: 0.15 }}
        onClick={e => e.stopPropagation()}
        className="bg-surface border border-line p-5 rounded-t-2xl sm:rounded-2xl w-full max-w-md shadow-2xl max-h-[85dvh] overflow-y-auto space-y-4">
        {children}
      </motion.div>
    </div>
  );
}

export function QuickSheet({ player, pos, label, players, legal, blocked, canError, used, limit, onError, onSub, onClose, onPause }: {
  player: Player; pos: number | null; label: string; players: Player[]; legal: string[]; blocked: boolean; canError: boolean;
  used: number; limit: number; onError: () => void; onSub: (inId: string) => void; onClose: () => void; onPause?: () => void;
}) {
  // Only legal subs are offered (see legalSubsIn)
  const bench = players.map((p, i) => ({ p, i })).filter(x => legal.includes(x.p.id));
  // Suggested first: same role; setter and opposite also suggest each other. Then by jersey number.
  const pair: Partial<Record<string, string>> = { setter: 'opposite', opposite: 'setter' };
  const suggested = (r: string) => r === player.role || r === pair[player.role];
  const rank = (r: string) => (r === player.role ? 0 : suggested(r) ? 1 : 2);
  const num = (x: { p: Player }) => parseInt(x.p.number, 10) || 999;
  const sorted = [...bench].sort((a, b) => rank(a.p.role) - rank(b.p.role) || num(a) - num(b));
  const subsOpen = !blocked && used < limit;
  return (
    <Sheet onClose={onClose}>
      <div className="flex justify-between items-start">
        <div>
          <div className="font-display text-3xl font-bold uppercase tracking-[0.04em] leading-none">{label}</div>
          <div className="font-display text-xs font-semibold tracking-[0.12em] text-mute mt-1">{t(ROLE_SHORT[player.role])}{pos ? ` · P${pos}` : ''}</div>
        </div>
        <div className="flex items-center gap-2">
          {onPause && <MatchHomeButton onHome={onPause} />}
          <button onClick={onClose} aria-label={t('Close')} className="w-10 h-10 rounded-lg border border-line flex items-center justify-center"><X className="w-5 h-5" /></button>
        </div>
      </div>
      <div className="relative">
        <button onClick={onError} disabled={!canError}
          className={`w-full h-16 rounded-xl font-display text-lg font-bold tracking-[0.12em] uppercase disabled:opacity-30 ${TONE_CLASS.poor} ${TONE_BORDER.poor}`}>{t("Unforced error")}</button>
        <span className="absolute top-1/2 -translate-y-1/2 right-3.5 flex"><InfoDot light text={t("Net touch, foot fault, double contact. +1 them. Pass and attacks so far stay recorded.")} /></span>
      </div>
      {player.role === 'libero' && (
        <>
          <div className="flex justify-between items-center">
            <span className="font-display text-xs font-bold tracking-[0.14em] uppercase text-mute">{t('Libero swap')}{blocked ? ` · ${t('after the rally')}` : ''}</span>
            <InfoDot light text={t("Doesn't count as a sub.")} />
          </div>
          {players.filter(p => p.role === 'libero' && p.id !== player.id).length === 0 && <p className="text-sm text-mute">{t('No other libero in roster.')}</p>}
          <div className="grid grid-cols-2 gap-2">
            {players.map((p, i) => ({ p, i })).filter(x => x.p.role === 'libero' && x.p.id !== player.id).map(({ p, i }) => (
              <button key={p.id} onClick={() => onSub(p.id)} disabled={blocked}
                className="h-14 rounded-lg text-left px-3.5 flex flex-col justify-center disabled:opacity-30 border-[1.5px] border-primary">
                <span className="font-display text-lg font-bold uppercase leading-tight truncate">{p.name.trim() || playerLabel(p, i)}</span>
                <span className="font-display text-[11px] font-semibold tracking-[0.1em] text-mute">{p.number.trim() ? `#${p.number.trim()} · ` : ''}{t(ROLE_SHORT[p.role])}</span>
              </button>
            ))}
          </div>
        </>
      )}
      {player.role !== 'libero' && (
        <>
          <div className="flex justify-between items-center">
            <span className="font-display text-xs font-bold tracking-[0.14em] uppercase text-mute">{t('Sub')} · {used}/{limit}{blocked ? ` · ${t('after the rally')}` : ''}</span>
            <InfoDot light text={t("Only legal subs are shown. Same role first (orange); setter and opposite also suggest each other.")} />
          </div>
          {!blocked && used >= limit && <p className="text-sm text-bad">{t("Sub limit reached.")}</p>}
          {!blocked && used < limit && sorted.length === 0 && <p className="text-sm text-mute">{t("No legal sub.")}</p>}
          <div className="grid grid-cols-2 gap-2">
            {sorted.map(({ p, i }) => (
              <button key={p.id} onClick={() => onSub(p.id)} disabled={!subsOpen}
                className={`h-14 rounded-lg text-left px-3.5 flex flex-col justify-center disabled:opacity-30 ${suggested(p.role) ? 'border-[1.5px] border-primary' : 'border border-line'}`}>
                <span className="font-display text-lg font-bold uppercase leading-tight truncate">{p.name.trim() || playerLabel(p, i)}</span>
                <span className="font-display text-[11px] font-semibold tracking-[0.1em] text-mute">{p.number.trim() ? `#${p.number.trim()} · ` : ''}{t(ROLE_SHORT[p.role])}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </Sheet>
  );
}
