import { courtRow } from '../../shared/ui/courtStyles';
import { segmentButton } from '../../shared/ui/buttonStyles';
import { formatPercent as pct } from '../../shared/ui/formatPercent';
import { useMemo, useRef, useState } from 'react';
import { t } from '../../shared/i18n/i18n';
import {
  catAt,
  oppEfficiency,
  numsOf,
  OPP_CATS,
  oppAtRotation,
  oppDistribution,
  oppPassRows,
  oppSlotShares,
} from '../../domain/lineup/opponentCourt';
import type { Line, OppCourt, OppPhase, OppSelection } from '../../domain/lineup/opponentCourt';
import { isExpectedReceiver } from '../../domain/rally/receptionGuidance';
import { attackLayout } from '../../domain/rally/attackOrder';
import { courtTileClass, CourtTileText } from './LiveCourtParts';
import { PASS_SCALE, TONE_CLASS } from '../../shared/ui/ratingScales';
import { COURT_LAYOUT, type OppCat as OppCatT } from '../../contracts/lineup';
import { type GameState } from '../../contracts/match';

const effTone = (v: number | null) =>
  v === null ? 'text-mute' : v >= 0.3 ? 'text-good' : v < 0 ? 'text-bad' : 'text-ink';
const heat = (p: number) => `rgba(178,123,255,${(0.05 + 0.85 * Math.min(p, 1)).toFixed(2)})`;

// ---------- Live: their court on the Their attack step ----------
export function OppCourtTiles({
  state,
  setNum,
  c,
  selected,
  onSelect,
  onLong,
  receiving = false,
}: {
  state: GameState;
  setNum: number;
  c: OppCourt;
  receiving?: boolean;
  selected: OppSelection;
  onSelect: (slot: number | 'libero') => void;
  onLong: (target: number | 'libero') => void;
}) {
  const shares = useMemo(() => oppSlotShares(state, setNum, c.rotation, c), [state, setNum, c]);
  // IDS-132: their attack shows their players in attack order by role; their pass keeps the rotation order
  const layout = receiving
    ? COURT_LAYOUT
    : attackLayout(c.posSlot.map((slot, idx) => (c.liberoPos === idx + 1 ? 'L' : c.roles[slot])));
  return (
    <div className="space-y-2.5" data-opp-court>
      {layout.map((row, r) => (
        <div key={row.includes(3) ? 'front' : 'back'} className={courtRow(r)}>
          {row.map((pos) => {
            const idx = pos - 1;
            const slot = c.posSlot[idx];
            const isLib = c.liberoPos === pos;
            const role = c.roles[slot];
            const l: Line | undefined = shares.by[slot];
            const share = shares.total ? (l?.n ?? 0) / shares.total : 0;
            const sel = isLib ? receiving && selected === 'libero' : selected === slot;
            const num = isLib ? c.liberoNum : c.nums[slot];
            const expected = isExpectedReceiver(
              receiving,
              isLib ? 'libero' : role,
              !!num?.trim() && num.trim() !== '?',
            );
            const showStats = !isLib && role !== 'S' && shares.total > 0;
            const heated = showStats && !receiving;
            return (
              <OppTile
                key={pos}
                onTap={() => {
                  if (!isLib) onSelect(slot);
                  else if (receiving) onSelect('libero');
                }}
                onLong={() => onLong(isLib ? 'libero' : slot)}
                className={courtTileClass({
                  team: 'opponent',
                  selected: sel,
                  libero: isLib,
                  expected,
                  receiving,
                  dimmed: isLib && !receiving,
                  heated,
                })}
                style={{ background: heated ? heat(share / 0.7) : undefined }}
                data={{
                  'data-expected-receiver': expected ? '1' : '0',
                  'data-opp-slot': String(slot),
                  'data-opp-lib': isLib ? '1' : '0',
                  'data-opp-num': isLib ? c.liberoNum : c.nums[slot],
                  'data-share': String(Math.round(share * 100)),
                }}
              >
                <CourtTileText
                  team="opponent"
                  pos={receiving ? pos : null}
                  main={isLib ? c.liberoNum || 'L' : c.nums[slot]}
                  isNumber
                  playerRole={isLib ? t('L') : t(role)}
                  selected={sel}
                  heated={heated}
                />
                {expected && <span className="sr-only">{t('Expected receiver')}</span>}
                {showStats && (
                  <span className="font-display text-caption leading-none font-bold tracking-[0.02em] whitespace-nowrap flex max-w-full flex-wrap justify-center gap-x-1.5 gap-y-0.5">
                    <span>{pct(share)}</span>
                    {l && l.n > 0 && (
                      <span className={effTone(oppEfficiency(l))}>
                        {t('EFF')} {pct(oppEfficiency(l))}
                      </span>
                    )}
                  </span>
                )}
              </OppTile>
            );
          })}
        </div>
      ))}
    </div>
  );
}

function OppTile({
  children,
  className,
  style,
  onTap,
  onLong,
  disabled,
  data,
}: {
  children: React.ReactNode;
  className: string;
  style?: React.CSSProperties;
  onTap: () => void;
  onLong: () => void;
  disabled?: boolean;
  data: Record<string, string>;
}) {
  const timer = useRef<number | undefined>(undefined);
  const fired = useRef(false);
  const origin = useRef<{ x: number; y: number } | null>(null);
  const fire = () => {
    if (fired.current) return;
    fired.current = true;
    window.clearTimeout(timer.current);
    onLong();
  };
  return (
    <button
      {...data}
      disabled={disabled}
      className={className}
      style={{ ...style, WebkitTouchCallout: 'none', touchAction: 'manipulation' }}
      onPointerDown={(e) => {
        fired.current = false;
        origin.current = { x: e.clientX, y: e.clientY };
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(fire, 450);
      }}
      onPointerMove={(e) => {
        const o = origin.current;
        if (o && Math.hypot(e.clientX - o.x, e.clientY - o.y) > 12) {
          window.clearTimeout(timer.current);
          origin.current = null;
        }
      }}
      onPointerUp={() => {
        window.clearTimeout(timer.current);
        origin.current = null;
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        fire();
      }}
      onClick={() => {
        if (!fired.current) onTap();
        fired.current = false;
      }}
    >
      {children}
    </button>
  );
}

// ---------- Left panel: their set distribution ----------
export function OppPanel({ state, setNum, c }: { state: GameState; setNum: number; c: OppCourt }) {
  const [ph, setPh] = useState<OppPhase>('all');
  const [scope, setScope] = useState<'set' | 'match'>('set');
  const dist = useMemo(
    () => oppDistribution(state, scope === 'set' ? setNum : null, ph, c),
    [state, setNum, scope, ph, c],
  );
  const rot = c.rotation ?? 1;
  // Numbers = who attacked in that cell (from the attacks). No attacks yet: who plays there now, greyed
  const now = (cat: string, r: number) => {
    const at = oppAtRotation(c, r);
    const idx = at.findIndex((s, i) => catAt(c.roles[s], i) === cat);
    return idx >= 0 ? c.nums[at[idx]] : '';
  };
  const numLabel = (cat: OppCatT, r: number) => {
    const hit = numsOf(dist[r].cats[cat]).filter((n) => n !== '?');
    if (hit.length) return <span className="text-secondary">{hit.map((n) => `#${n}`).join(' · ')}</span>;
    const n = now(cat, r);
    return n ? <span className="text-mute">#{n}</span> : null;
  };
  const seg = <T extends string>(opts: [T, string][], v: T, set: (x: T) => void) => (
    <div className="flex rounded-lg border border-line overflow-hidden shrink-0">
      {opts.map(([k, label]) => (
        <button
          key={k}
          onClick={() => set(k)}
          data-opp-filter={k}
          className={`${segmentButton} text-caption tracking-label-wide ${v === k ? 'bg-ink text-background' : 'text-mute'}`}
        >
          {t(label)}
        </button>
      ))}
    </div>
  );
  const cur = dist[rot];
  const passes = useMemo(() => oppPassRows(state, scope === 'set' ? setNum : null, c), [state, setNum, scope, c]);
  const share = (n: number, d: number) => (d ? pct(n / d) : '–');
  return (
    <div className="flex-1 min-h-0 overflow-y-auto" data-opp-panel>
      <div className="flex flex-wrap items-center gap-2 mb-2">
        {seg<OppPhase>(
          [
            ['all', 'All'],
            ['good', 'Pass #/+'],
            ['bad', 'Pass −/!'],
          ],
          ph,
          setPh,
        )}
        {seg<'set' | 'match'>(
          [
            ['set', 'Set'],
            ['match', 'Match'],
          ],
          scope,
          setScope,
        )}
      </div>
      <div className="font-display text-sm font-bold tracking-display uppercase text-secondary mb-1">
        {t('Their sets')} · R{rot}
      </div>
      {OPP_CATS.map((cat) => {
        const l = cur.cats[cat];
        const share = cur.total ? l.n / cur.total : 0;
        const e = oppEfficiency(l);
        return (
          <div
            key={cat}
            data-opp-bar={cat}
            className="grid grid-cols-[96px_minmax(0,1fr)_52px_64px] items-center gap-2.5 py-1.5 border-t border-line"
          >
            <span className="font-display text-base font-bold truncate">
              {t(cat)} {numLabel(cat, rot)}
            </span>
            <div className="h-4 bg-card rounded-sm">
              <div
                className="h-full rounded-sm bg-secondary"
                style={{ width: `${share * 100}%`, opacity: 0.35 + share }}
              />
            </div>
            <span className="font-display text-lg font-bold text-right tabular-nums">
              {cur.total ? pct(share) : '–'}
            </span>
            <span className="font-display text-xs font-bold text-right text-mute tabular-nums">
              {l.n} · <span className={effTone(e)}>{pct(e)}</span>
            </span>
          </div>
        );
      })}
      <div className="font-display text-xs font-bold tracking-display uppercase text-mute mt-4 mb-1">
        {t('All rotations')}
      </div>
      <div className="grid grid-cols-[30px_repeat(4,minmax(0,1fr))] gap-x-3 px-1 pb-1">
        <span />
        {OPP_CATS.map((cat) => (
          <span key={cat} className="font-display text-caption font-bold tracking-widest text-mute">
            {t(cat)}
          </span>
        ))}
      </div>
      {[1, 2, 3, 4, 5, 6].map((r) => {
        const b = dist[r];
        const shares = OPP_CATS.map((cat) => (b.total ? b.cats[cat].n / b.total : 0));
        const mx = Math.max(...shares);
        return (
          <div
            key={r}
            data-opp-rot={r}
            className={`grid grid-cols-[30px_repeat(4,minmax(0,1fr))] gap-x-3 items-center px-1 py-1 border-t border-line ${r === rot ? 'outline outline-[1.5px] outline-secondary rounded' : ''}`}
          >
            <span className={`font-display text-sm font-bold ${r === rot ? 'text-secondary' : ''}`}>R{r}</span>
            {OPP_CATS.map((cat, i) => (
              <div key={cat} className="flex flex-col gap-0.5">
                <div className="flex justify-between gap-1 font-display text-caption font-bold">
                  <span className="truncate">{numLabel(cat, r)}</span>
                  <span className={shares[i] === mx && b.total ? '' : 'text-mute'}>
                    {b.total ? pct(shares[i]) : ''}
                  </span>
                </div>
                <div className="h-1.5 bg-card rounded-sm">
                  <div
                    className="h-full rounded-sm bg-secondary"
                    style={{ width: `${shares[i] * 100}%`, opacity: shares[i] === mx && b.total ? 1 : 0.45 }}
                  />
                </div>
              </div>
            ))}
          </div>
        );
      })}
      {/* Their passing: same table as Passing in Analysis, team in purple */}
      <div className="font-display text-xs font-bold tracking-display uppercase text-mute mt-5 mb-1.5">
        {t('Their passing')}
      </div>
      {passes.length === 0 ? (
        <div className="text-sm text-mute">–</div>
      ) : (
        <div
          className="grid grid-cols-[52px_30px_repeat(3,44px)_repeat(6,minmax(22px,1fr))] gap-x-1.5 gap-y-2 items-center"
          data-opp-pass
        >
          <span />
          <span className="font-display text-caption font-bold tracking-label-wide text-mute text-right">N</span>
          {['Pos', 'Perf', 'Err'].map((h) => (
            <span key={h} className="font-display text-caption font-bold tracking-label-wide text-mute text-right">
              {t(h)}
            </span>
          ))}
          {PASS_SCALE.map((sc) => (
            <span
              key={sc.code}
              className={`h-5 rounded-sm flex items-center justify-center font-display text-xs font-bold ${TONE_CLASS[sc.tone]}`}
              title={t(sc.label)}
            >
              {sc.sym}
            </span>
          ))}
          {passes.map((r) => (
            <div key={r.id} className="contents" data-opp-pass-row={r.name}>
              <span className={`font-display text-base font-bold truncate ${r.id === 'team' ? 'text-secondary' : ''}`}>
                {r.id === 'team' ? t('Team') : r.name}
              </span>
              <span className="text-right font-display text-sm text-mute tabular-nums">{r.n}</span>
              <span className="text-right font-display text-base font-bold tabular-nums">
                {share(r.counts['#'] + r.counts['+'], r.n)}
              </span>
              <span className="text-right font-display text-base tabular-nums">{share(r.counts['#'], r.n)}</span>
              <span className={`text-right font-display text-base tabular-nums ${r.counts['='] ? 'text-bad' : ''}`}>
                {share(r.counts['='], r.n)}
              </span>
              {PASS_SCALE.map((sc) => (
                <span
                  key={sc.code}
                  className={`text-center font-display text-sm tabular-nums ${r.counts[sc.code] ? '' : 'text-mute/40'}`}
                >
                  {r.counts[sc.code]}
                </span>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
