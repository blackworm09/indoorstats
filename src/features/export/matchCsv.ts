import {
  attackByRotation,
  winLoss,
  type LogEntry,
  type PhaseRow,
  type ScaleRow,
} from '../../application/analysis/analysis';
import {
  oppEfficiency,
  OPP_CATS,
  oppDistribution,
  oppPassRows,
  type OppPhase,
} from '../../domain/lineup/opponentCourt';
import { ROLE_LABEL } from '../../contracts/lineup';
import { type GameState } from '../../contracts/match';
import { calculateStats, rotationTable, statsByPosition } from '../../domain/analysis/matchStats';
import { formatValue, playerLabel } from '../../shared/formatting/playerStats';
import { csvRow, csvText, csvValue } from './csvCell';

type MatchCsvContext = {
  matchDateLabel: string;
  getFallbackFileDate: () => string;
  passing: readonly ScaleRow[];
  serving: readonly ScaleRow[];
  attackPhases: readonly PhaseRow[];
  history: readonly LogEntry[];
  alertLabel: string;
  formatEventTime: (time: number) => string;
};

export function createMatchCsv(gameState: GameState, context: MatchCsvContext) {
  const st = calculateStats(gameState, null);
  const date = context.matchDateLabel;
  const opp = gameState.opponentName || 'Opponent';
  // IDS-124: free text is serialized per cell via csvText, app-computed values via csvValue.
  let csv = csvRow(csvText(`Match Date: ${date}`));
  csv += csvRow(csvText(`Opponent: ${opp}`));
  csv += csvRow(csvValue(`Sets: ${gameState.sets.own} - ${gameState.sets.opponent}`));
  if (gameState.setHistory.length) {
    csv += csvRow(
      csvValue(`Set Scores: ${gameState.setHistory.map((s, i) => `Set${i + 1} ${s.own}-${s.opponent}`).join(', ')}`),
    );
  }
  csv += `\nPlayer,Role,Serve -,Serve 0,Serve #,Serve Eff,Attack -,Attack 0,Attack #,Attack Recycles,Attack Eff,Pass -,Pass 0,Pass #,Pass Eff,Set Attempts,Assists,Assist %,W-L\n`;
  const wlMap = winLoss(gameState, null);
  const line = (label: string, role: string, s: typeof st.team, wlv: string) =>
    `${csvText(label)},${csvValue(role)},${s.serve.minus},${s.serve.zero},${s.serve.plus},${formatValue('serve', s.serve.value)},` +
    `${s.attack.minus},${s.attack.zero - s.attack.recycle},${s.attack.plus},${s.attack.recycle},${formatValue('attack', s.attack.value)},` +
    `${s.pass.minus},${s.pass.zero},${s.pass.plus},${formatValue('pass', s.pass.value)},` +
    `${s.set.total},${s.set.plus},${formatValue('set', s.set.value)},${wlv}\n`;
  st.players.forEach((ps) => {
    const idx = gameState.players.findIndex((p) => p.id === ps.player.id);
    csv += line(playerLabel(ps.player, idx), ROLE_LABEL[ps.player.role], ps, String(wlMap[ps.player.id] ?? 0));
  });
  csv += line('TEAM', '', st.team, '');
  csv += `\nBY ROTATION\nRotation,Won,Lost,Side-out won,Side-out total,Break won,Break total\n`;
  rotationTable(gameState, null).forEach((r) => {
    csv += `R${r.rotation},${r.won},${r.lost},${r.soWon},${r.soTotal},${r.bpWon},${r.bpTotal}\n`;
  });
  csv += `\nBY POSITION\nPlayer,Position,Serve Eff,Serve n,Attack Eff,Attack n,Pass Eff,Pass n\n`;
  gameState.players.forEach((pl, idx) => {
    const bp = statsByPosition(gameState, pl.id, null);
    Object.keys(bp)
      .map(Number)
      .sort()
      .forEach((pos) => {
        const b = bp[pos];
        csv += `${csvText(playerLabel(pl, idx))},P${pos},${formatValue('serve', b.serve.value)},${b.serve.total},${formatValue('attack', b.attack.value)},${b.attack.total},${formatValue('pass', b.pass.value)},${b.pass.total}\n`;
      });
  });
  const o = st.opponent;
  csv += `\nOPPONENT\nAttack points,${o.opp_attack_point}\nAces,${o.opp_ace}\nAttack mistakes,${o.opp_attack_error}\nService mistakes,${o.opp_serve_error}\nOur blocks,${o.opp_blocked}\nOur unforced errors,${o.own_error}\nOther points us,${o.other_us}\nOther points them,${o.other_them}\n`;
  const p100 = (v: number | null) => (v === null ? '' : `${Math.round(v * 100)}%`);
  csv += `\nPASSING (scale)\nPlayer,N,=,/,-,!,+,#,Positive %,Perfect %,Error %\n`;
  context.passing.forEach((r) => {
    const c = r.counts;
    csv += `${csvText(r.name)},${r.n},${c['=']},${c['/']},${c['-']},${c['!']},${c['+']},${c['#']},${p100((c['#'] + c['+']) / r.n)},${p100(c['#'] / r.n)},${p100(c['='] / r.n)}\n`;
  });
  csv += `\nSERVING (scale)\nPlayer,N,=,-,!,+,/,#,Pressure %\n`;
  context.serving.forEach((r) => {
    const c = r.counts;
    csv += `${csvText(r.name)},${r.n},${c['=']},${c['-']},${c['!']},${c['+']},${c['/']},${c['#']},${p100((c['#'] + c['+'] + c['/']) / r.n)}\n`;
  });
  csv += `\nATTACK BY ROTATION (eff / attempts)\nPlayer,R1,R2,R3,R4,R5,R6,All\n`;
  attackByRotation(gameState, null).rows.forEach((r) => {
    csv += `${csvText(r.name)},${r.byRot.map((l) => (l.att ? `${p100(l.eff)} / ${l.att}` : '')).join(',')},${p100(r.all.eff)} / ${r.all.att}\n`;
  });
  csv += `\nATTACK BY PASS (eff / attempts)\nPlayer,In system,Out of system,Transition\n`;
  context.attackPhases.forEach((r) => {
    const f = (l: { eff: number | null; att: number }) => (l.att ? `${p100(l.eff)} / ${l.att}` : '');
    csv += `${csvText(r.name)},${f(r.byPhase.in)},${f(r.byPhase.out)},${f(r.byPhase.transition)}\n`;
  });
  // Opponent scouting (whole match, every player who played)
  const oppAtt = gameState.events.filter((e) => e.kind === 'oppAttack');
  const oppPass = oppPassRows(gameState, null, null);
  if (oppAtt.length || oppPass.length) {
    const eff100 = (l: { n: number; kill: number; err: number }) =>
      l.n ? p100(oppEfficiency({ ...l, nums: {} })) : '';
    csv += `\nOPPONENT PASSING (scale)\nPlayer,N,=,/,-,!,+,#,Positive %,Perfect %,Error %\n`;
    oppPass.forEach((r) => {
      const c = r.counts;
      csv += `${r.id === 'team' ? 'TEAM' : csvText(r.name)},${r.n},${c['=']},${c['/']},${c['-']},${c['!']},${c['+']},${c['#']},${p100((c['#'] + c['+']) / r.n)},${p100(c['#'] / r.n)},${p100(c['='] / r.n)}\n`;
    });
    const byNum: Record<
      string,
      {
        cat: Set<string>;
        all: { n: number; kill: number; err: number };
        good: { n: number; kill: number; err: number };
      }
    > = {};
    oppAtt.forEach((e) => {
      if (e.kind !== 'oppAttack' || !e.num) return;
      const r = (byNum[e.num] ??= { cat: new Set(), all: { n: 0, kill: 0, err: 0 }, good: { n: 0, kill: 0, err: 0 } });
      if (e.cat) r.cat.add(e.cat);
      for (const l of [r.all, ...(e.pass === '#' || e.pass === '+' ? [r.good] : [])]) {
        l.n++;
        if (e.code === 'kill') l.kill++;
        if (e.code === 'err' || e.code === 'blk') l.err++;
      }
    });
    csv += `\nOPPONENT ATTACK BY PLAYER\nPlayer,Role,Attempts,Kills,Errors (incl. our blocks),Eff,Attempts after #/+ pass,Eff after #/+ pass\n`;
    Object.entries(byNum)
      .sort((a, b) => b[1].all.n - a[1].all.n)
      .forEach(([n, r]) => {
        csv += `${csvText(`#${n}`)},${csvValue([...r.cat].join('/'))},${r.all.n},${r.all.kill},${r.all.err},${eff100(r.all)},${r.good.n},${eff100(r.good)}\n`;
      });
    const untapped = oppAtt.filter((e) => e.kind === 'oppAttack' && !e.num).length;
    if (untapped) csv += `No attacker tapped,,${untapped}\n`;
    const phases: [OppPhase, string][] = [
      ['all', 'all attacks'],
      ['good', 'after their #/+ pass'],
      ['bad', 'after their −/! pass'],
    ];
    phases.forEach(([ph, label]) => {
      const d = oppDistribution(gameState, null, ph, null);
      csv += `\nOPPONENT SETTER DISTRIBUTION · ${label} (share / attempts / eff)\nRotation,${OPP_CATS.join(',')},Setter dump,Total\n`;
      for (let r = 1; r <= 6; r++) {
        const b = d[r];
        const cell = (l: { n: number; kill: number; err: number }) =>
          l.n ? `${p100(l.n / b.total)} / ${l.n} / ${eff100(l)}` : '';
        csv += `R${r},${OPP_CATS.map((c) => cell(b.cats[c])).join(',')},${cell(b.cats.S)},${b.total}\n`;
      }
    });
  }
  csv += `\nEVENT LOG (time = when the scout tapped)\nTime,Set,Score,Event\n`;
  context.history.forEach((h) => {
    const score = h.kind === 'point' || h.kind === 'correction' || h.kind === 'alert' ? `${h.own}:${h.opponent}` : '';
    const prefix = h.kind === 'alert' ? `${context.alertLabel}: ` : '';
    csv += csvRow(
      csvValue(context.formatEventTime(h.time)),
      csvValue(h.set),
      csvValue(score),
      csvText(`${prefix}${h.text}`),
    );
  });
  const safe = (x: string) => x.replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_|_$/g, '');
  const fileDate = gameState.matchDate || context.getFallbackFileDate();
  return {
    contents: '\ufeff' + csv,
    fileName: `IndoorStats_${fileDate.slice(0, 10)}_${safe(opp)}.csv`,
    title: `IndoorStats · vs ${opp} · ${date}`,
  };
}
