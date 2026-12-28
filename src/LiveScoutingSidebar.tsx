import { compactTitle, compactMetric, tableRow, tableScroll } from './shared/ui/statisticsStyles';
import { compactButton, compactChoice, neutralChoice, segmentButton } from './shared/ui/buttonStyles';
import { withOccurrenceKeys } from './shared/ui/listKeys';
import { formatPercent as pct } from './shared/ui/formatPercent';
import { useMemo, useState } from 'react';
import { computeAlerts, N_MIN } from './alerts';
import { attackBreakdown, passRows, serveRows, winLoss } from './analysis';
import { t } from './i18n';
import { OppPanel } from './OpponentLiveViews';
import type { OppCourt } from './opp';
import PointHistory from './PointHistory';
import { activePlayers } from './roster';
import { InfoDot } from './shared/ui/InfoDot';
import { PASS_SCALE, SERVE_SCALE, type Tone } from './shared/ui/ratingScales';
import type { GameState, Player, Skill, StatEvent } from './types';

export function LiveScoutingSidebar({
  inert,
  gameState,
  setNum,
  rotation,
  display,
  opp,
}: {
  inert: boolean;
  gameState: GameState;
  setNum: number;
  rotation: number | null;
  display: (string | null)[];
  opp: OppCourt | null;
}) {
  return (
    <aside
      inert={inert}
      className="order-2 lg:order-1 min-w-0 lg:overflow-y-auto shrink-0 lg:shrink flex flex-col lg:min-h-0 border-t lg:border-t-0 lg:border-r border-line"
    >
      <PointHistory events={gameState.events} set={setNum} />
      <AlertsPanel gameState={gameState} rotation={rotation} display={display} />
      <StatsTable gameState={gameState} display={display} setNum={setNum} opp={opp} />
    </aside>
  );
}

type AlertFilter = 'all' | 'player' | 'rotation' | 'team';
const alertCat = (id: string): Exclude<AlertFilter, 'all'> =>
  /^A(3|4|8r)/.test(id) ? 'rotation' : /^A(5|7)$/.test(id) ? 'team' : 'player';
const FILTER_LABEL: Record<AlertFilter, string> = { all: 'All', player: 'Players', rotation: 'Rotation', team: 'Team' };
const TAG_LABEL: Record<Exclude<AlertFilter, 'all'>, string> = { player: 'Player', rotation: 'Rotation', team: 'Team' };

// Top 3 now; Show all = every alert that is true now plus everything logged this match
function AlertsPanel({
  gameState,
  rotation,
  display,
}: {
  gameState: GameState;
  rotation: number | null;
  display: (string | null)[];
}) {
  const [showAll, setShowAll] = useState(false);
  const [filter, setFilter] = useState<AlertFilter>('all');
  const [menu, setMenu] = useState(false);
  const all = useMemo(() => computeAlerts(gameState, rotation, display), [gameState, rotation, display]);
  const keep = (id: string) => filter === 'all' || alertCat(id) === filter;
  const now = all.filter((a) => keep(a.id));
  const shown = showAll ? now : now.slice(0, 3);
  const log = showAll
    ? withOccurrenceKeys(gameState.alertLog ?? [], (a) => JSON.stringify([a.id, a.set, a.time, a.own, a.opponent]))
        .filter(({ item }) => keep(item.id))
        .reverse()
    : [];
  const tagTone = () => 'text-mute';
  return (
    <div className={`flex flex-col p-4 lg:p-5 min-h-0 ${showAll ? 'flex-1' : ''}`}>
      <div className="flex flex-wrap items-center gap-2 mb-2">
        <span className={compactTitle}>{t('Alerts')}</span>
        <span className="font-display text-xs font-bold tracking-widest uppercase text-mute">· {now.length}</span>
        <InfoDot
          light
          text={t(
            'Max 3, most important first. Shown while true. No rate before {n} actions. Starts fresh every set.',
            { n: N_MIN },
          )}
        />
        <div className="flex-1" />
        <div className="relative">
          <button
            onClick={() => setMenu((m) => !m)}
            data-alert-filter
            className={`${compactButton} tracking-label-wide text-xs whitespace-nowrap`}
          >
            {t('Filter')}: {t(FILTER_LABEL[filter])} ▾
          </button>
          {menu && (
            <div className="absolute right-0 top-[calc(100%+6px)] z-30 w-44 rounded-lg bg-surface border border-line shadow-2xl p-1">
              {(Object.keys(FILTER_LABEL) as AlertFilter[]).map((f) => (
                <button
                  key={f}
                  onClick={() => {
                    setFilter(f);
                    setMenu(false);
                  }}
                  className={`w-full text-left px-3 py-2 rounded-md font-display font-bold tracking-label uppercase text-sm ${filter === f ? 'text-ink bg-background' : ''}`}
                >
                  {t(FILTER_LABEL[f])}
                </button>
              ))}
            </div>
          )}
        </div>
        <button
          onClick={() => setShowAll((v) => !v)}
          data-alert-all
          className={`${compactChoice} tracking-label-wide text-xs whitespace-nowrap ${neutralChoice(showAll)}`}
        >
          {showAll ? t('Top 3') : t('Show all')}
        </button>
      </div>
      <div className={showAll ? 'flex-1 min-h-0 overflow-y-auto' : ''}>
        {shown.length === 0 && <p className="text-sm text-mute py-2">{t('Nothing right now.')}</p>}
        {shown.map((a) => (
          <div key={a.id} data-alert={a.id} className="flex gap-3 items-start py-2 border-t border-line">
            <span
              className={`w-[70px] shrink-0 pt-0.5 font-display text-caption font-bold tracking-widest uppercase ${tagTone()}`}
            >
              {t(TAG_LABEL[alertCat(a.id)])}
            </span>
            <span className={`text-sm leading-snug font-bold ${a.tone === 'bad' ? '' : 'text-mute'}`}>{a.text}</span>
          </div>
        ))}
        {showAll && log.length > 0 && (
          <>
            <div className="pt-3 pb-1 font-display text-caption font-bold tracking-display-wide uppercase text-mute">
              {t('Earlier')}
            </div>
            {log.map(({ key, item: a }) => (
              <div key={key} data-alert-log className="flex gap-3 items-start py-1.5 border-t border-line">
                <span className="w-[70px] shrink-0 pt-0.5 font-display text-caption font-bold tracking-label text-mute whitespace-nowrap">
                  {t('SET')} {a.set} · {a.own}:{a.opponent}
                </span>
                <span className="text-detail leading-snug text-mute">{a.text}</span>
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
}

const pctTxt = (n: number, d: number) => pct(d ? n / d : null);

// Dot colours = the rating button colours (neutral a bit lighter so it shows on the dark panel)
const DOT_BG: Record<Tone, string> = {
  poor: '#9F1239',
  rose: '#F43F5E',
  low: '#FDA4AF',
  neu: '#4A515C',
  good: '#6EE7B7',
  mid: '#10B981',
  top: '#047857',
};
const FORM_SLOTS = [1, 2, 3, 4, 5] as const;
const FORM_N = FORM_SLOTS.length;
export function attackTone(e: StatEvent): Tone {
  const c = e.code;
  const k = c ?? (e.grade === 'plus' ? 'kill' : e.grade === 'minus' ? 'err' : 'play');
  return k === 'err' || k === 'blk' ? 'poor' : k === 'rec' ? 'good' : k === 'kill' ? 'top' : 'neu'; // error and blocked: one red
}
const toneOfStat = (e: StatEvent): Tone => {
  const c = e.code;
  if (e.skill === 'attack') return attackTone(e);
  const scale = e.skill === 'pass' ? PASS_SCALE : SERVE_SCALE;
  const hit = c ? scale.find((x) => x.code === c) : undefined;
  return hit ? hit.tone : e.grade === 'plus' ? 'top' : e.grade === 'minus' ? 'poor' : 'neu';
};

// W-L next to the jersey number: grey, coloured from ±3
function WL({ v, className = 'ml-1.5 text-caption align-[1px]' }: { v: number; className?: string }) {
  const tone = v >= 3 ? 'text-good' : v <= -3 ? 'text-bad' : 'text-mute';
  return (
    <span data-wl={v} className={`font-display font-bold ${className} ${tone}`}>
      {v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '±0'}
    </span>
  );
}

function Dots({ list }: { list: StatEvent[] }) {
  const last = list.slice(-FORM_N);
  return (
    <div className="flex gap-1.5 justify-center" data-dots={last.map(toneOfStat).join(',')}>
      {FORM_SLOTS.slice(0, FORM_N - last.length).map((slot) => (
        <span
          key={`empty-${slot}`}
          className="w-[18px] h-[18px] rounded-full border-emphasis border-dashed border-[#2E333B]"
        />
      ))}
      {last.map((e) => (
        <span key={e.id} className="w-[18px] h-[18px] rounded-full" style={{ background: DOT_BG[toneOfStat(e)] }} />
      ))}
    </div>
  );
}

// SET: current set per player (on court first, then bench). FORM: each player's own last 5 per skill, on court only.
function StatsTable({
  gameState,
  display,
  setNum,
  opp,
}: {
  gameState: GameState;
  display: (string | null)[];
  setNum: number;
  opp: OppCourt | null;
}) {
  const [mode0, setMode] = useState<'set' | 'form' | 'opp'>(() => {
    try {
      const v = localStorage.getItem('indoorstats_statsview');
      return v === 'form' || v === 'opp' ? v : 'set';
    } catch {
      return 'set';
    }
  });
  const mode = mode0 === 'opp' && !opp ? 'set' : mode0;
  const pickMode = (m: 'set' | 'form' | 'opp') => {
    setMode(m);
    try {
      localStorage.setItem('indoorstats_statsview', m);
    } catch {
      /* ignore */
    }
  };
  const atk = useMemo(() => attackBreakdown(gameState, setNum), [gameState, setNum]);
  const pass = useMemo(() => passRows(gameState, setNum), [gameState, setNum]);
  const serve = useMemo(() => serveRows(gameState, setNum), [gameState, setNum]);
  const wl = useMemo(() => winLoss(gameState, setNum), [gameState, setNum]);
  const num = (p: Player) => parseInt(p.number, 10) || 999;
  const onCourt = gameState.players.filter((p) => display.includes(p.id)).sort((a, b) => num(a) - num(b));
  const bench = activePlayers(gameState)
    .filter((p) => !display.includes(p.id))
    .sort((a, b) => num(a) - num(b));
  const th = 'font-display text-caption font-bold tracking-label-wide text-mute text-right px-1.5 pb-1.5';
  const grp =
    'font-display text-detail font-bold tracking-display uppercase text-ink text-center px-1.5 pb-0.5 border-l border-line';
  const td = `text-right px-1.5 py-1 ${compactMetric}`;
  const label = (p: Player) => p.number.trim() || p.name.trim().slice(0, 3).toUpperCase();
  const row = (p: Player, dim: boolean) => {
    const a = atk.find((r) => r.id === p.id);
    const ps = pass.find((r) => r.id === p.id);
    const sv = serve.find((r) => r.id === p.id);
    const c = a?.counts;
    const eff = a?.line.eff ?? null;
    const att = a?.line.att ?? 0;
    const effTone = eff === null || att < N_MIN ? 'text-mute' : eff >= 0.3 ? 'text-good' : eff < 0.15 ? 'text-bad' : '';
    const pPos = ps ? ps.counts['#'] + ps.counts['+'] : 0;
    const pTone = !ps || ps.n < N_MIN ? '' : pPos / ps.n >= 0.5 ? 'text-good' : pPos / ps.n < 0.35 ? 'text-bad' : '';
    const err = c ? c.err + c.blk : 0;
    return (
      <tr key={p.id} data-stat={p.name.trim() || p.number} className={`${tableRow} ${dim ? 'opacity-45' : ''}`}>
        <td className="px-1.5 py-[5px] font-display text-base font-bold whitespace-nowrap w-14">
          {label(p)}
          <WL v={wl[p.id] ?? 0} />
        </td>
        <td className={`${td} border-l border-line ${effTone}`}>{pct(eff)}</td>
        <td className={`${td} ${c?.kill ? 'text-good' : 'text-mute'}`}>{c ? c.kill : 0}</td>
        <td className={`${td} ${c && c.play + c.rec ? '' : 'text-mute'}`}>{c ? c.play + c.rec : 0}</td>
        <td className={`${td} ${err ? 'text-bad' : 'text-mute'}`}>{err}</td>
        <td className={`${td} text-mute`}>{att}</td>
        <td className={`${td} border-l border-line ${pTone}`}>{ps ? pctTxt(pPos, ps.n) : '–'}</td>
        <td className={td}>{ps ? pctTxt(ps.counts['='] + ps.counts['/'] + ps.counts['-'], ps.n) : '–'}</td>
        <td className={`${td} border-l border-line`}>
          {sv ? pctTxt(sv.counts['#'] + sv.counts['/'] + sv.counts['+'], sv.n) : '–'}
        </td>
        <td className={td}>{sv ? pctTxt(sv.counts['='] + sv.counts['-'], sv.n) : '–'}</td>
      </tr>
    );
  };
  // FORM: whole match, in the order things happened
  const stats = useMemo(() => gameState.events.filter((e): e is StatEvent => e.kind === 'stat'), [gameState.events]);
  const of = (id: string, skill: Skill) => stats.filter((e) => e.playerId === id && e.skill === skill);
  const toggle = (
    <div className="flex rounded-lg border border-line overflow-hidden" role="group" aria-label="Stats view">
      {(opp ? (['set', 'form', 'opp'] as const) : (['set', 'form'] as const)).map((m) => (
        <button
          key={m}
          onClick={() => pickMode(m)}
          data-statsmode={m}
          className={`${segmentButton} text-xs tracking-widest ${mode === m ? (m === 'opp' ? 'bg-secondary text-background' : 'bg-ink text-background') : 'text-mute'}`}
        >
          {m === 'set' ? t('Set') : m === 'form' ? t('Form') : t('Opponent')}
        </button>
      ))}
    </div>
  );
  const legend = (tone: Tone, text: string) => (
    <span className="inline-flex items-center gap-1.5 mr-3">
      <span className="w-[11px] h-[11px] rounded-full" style={{ background: DOT_BG[tone] }} />
      {text}
    </span>
  );
  return (
    <div className="flex-1 min-h-0 flex flex-col border-t border-line p-4 lg:p-5">
      <div className="flex flex-wrap items-center gap-2 mb-1.5">
        <span className={compactTitle}>{t('Stats')}</span>
        <span className="font-display text-xs font-bold tracking-widest uppercase text-mute truncate">
          {mode === 'set'
            ? `· ${t('Set')} ${setNum}`
            : mode === 'form'
              ? `· ${t('Last 5 per player, oldest → newest')}`
              : ''}
        </span>
        <div className="flex-1" />
        {mode === 'set' && (
          <InfoDot
            light
            text={t(
              'K kills · N in play + recycle · ERR error + blocked · TOT attacks. Pass POS # and +, NEG = / −. Serve POS # / +, NEG = and −.',
            )}
          />
        )}
        {toggle}
      </div>
      {mode === 'opp' && opp ? (
        <OppPanel state={gameState} setNum={setNum} c={opp} />
      ) : (
        <div className={`${tableScroll} flex-1 min-h-0 overflow-y-auto`}>
          {mode === 'set' ? (
            <table className="w-full border-collapse" data-stats>
              <thead>
                <tr>
                  <th />
                  <th colSpan={5} className={grp}>
                    {t('Attack')}
                  </th>
                  <th colSpan={2} className={grp}>
                    {t('Pass')}
                  </th>
                  <th colSpan={2} className={grp}>
                    {t('Serve')}
                  </th>
                </tr>
                <tr>
                  <th className={`${th} text-left`}># W-L</th>
                  <th className={`${th} border-l border-line`}>{t('EFF')}</th>
                  <th className={th}>K</th>
                  <th className={th}>N</th>
                  <th className={th}>{t('ERR')}</th>
                  <th className={th}>{t('TOT')}</th>
                  <th className={`${th} border-l border-line`}>{t('POS')}</th>
                  <th className={th}>{t('NEG')}</th>
                  <th className={`${th} border-l border-line`}>{t('POS')}</th>
                  <th className={th}>{t('NEG')}</th>
                </tr>
              </thead>
              <tbody>
                {onCourt.map((p) => row(p, false))}
                {bench.length > 0 && (
                  <tr>
                    <td
                      colSpan={10}
                      className="pt-2.5 pb-1 px-1.5 font-display text-caption font-bold tracking-display-wide uppercase text-mute border-t border-line-strong"
                    >
                      {t('Bench')}
                    </td>
                  </tr>
                )}
                {bench.map((p) => row(p, true))}
              </tbody>
            </table>
          ) : (
            <>
              <table className="w-full border-collapse" data-form>
                <thead>
                  <tr>
                    <th className={`${th} text-left`}>#</th>
                    <th className={grp}>{t('Attack')}</th>
                    <th className={grp}>{t('Pass')}</th>
                    <th className={grp}>{t('Serve')}</th>
                  </tr>
                </thead>
                <tbody>
                  {onCourt.map((p) => (
                    <tr key={p.id} data-form-row={p.name.trim() || p.number} className="border-t border-line">
                      <td className="px-1.5 py-2 font-display text-base font-bold w-10">{label(p)}</td>
                      <td className="px-1.5 py-2 border-l border-line">
                        <Dots list={of(p.id, 'attack')} />
                      </td>
                      <td className="px-1.5 py-2 border-l border-line">
                        <Dots list={of(p.id, 'pass')} />
                      </td>
                      <td className="px-1.5 py-2 border-l border-line">
                        <Dots list={of(p.id, 'serve')} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="mt-3 font-display text-caption font-bold tracking-label uppercase text-mute">
                {legend('poor', t('Error / blocked'))}
                {legend('neu', t('In play'))}
                {legend('good', t('Recycle'))}
                {legend('top', t('Kill'))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
