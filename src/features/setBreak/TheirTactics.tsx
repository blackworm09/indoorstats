import { useMemo } from 'react';
import { opponentAttackRows, opponentRotationRows, opponentServeRows } from '../../domain/analysis/opponentReport';
import { t } from '../../shared/i18n/i18n';
import { oppPassRows } from '../../domain/lineup/opponentCourt';
import { compareJerseys } from '../../domain/roster/roster';
import { SetChips } from './SetTactics';
import { formatPercent as pct } from '../../shared/ui/formatPercent';
import type { GameState } from '../../contracts/match';
import { NumberTable } from '../analysis/AnalysisBlocks';
import { catRole } from '../../domain/analysis/analysisRules';

const share = (part: number, total: number) => (total ? part / total : null);

function playerRows(state: GameState, set: number | null) {
  const attacks = new Map(opponentAttackRows(state, set).map((row) => [row.id, row]));
  const serves = new Map(opponentServeRows(state, set).map((row) => [row.id, row]));
  const passes = new Map(
    oppPassRows(state, set, null)
      .slice(1)
      .map((row) => [row.id, row]),
  );
  const ids = [...new Set([...attacks.keys(), ...serves.keys(), ...passes.keys()])].filter(Boolean);
  return ids.sort(compareJerseys).map((id) => {
    const attack = attacks.get(id);
    const serve = serves.get(id);
    const pass = passes.get(id);
    const errors = attack ? attack.errors + attack.blocked : 0;
    return {
      id,
      label: (
        <>
          {id} <span className="text-sm text-mute">{attack?.cat && t(catRole(attack.cat)!)}</span>
        </>
      ),
      cells: [
        attack?.total ?? '–',
        attack?.kills ?? '–',
        attack ? errors : '–',
        pct(attack ? share(attack.kills - errors, attack.total) : null),
        pass?.n ?? '–',
        pct(pass ? share(pass.counts['#'] + pass.counts['+'], pass.n) : null),
        serve?.total ?? '–',
        serve?.aces ?? '–',
        serve?.errors ?? '–',
      ],
    };
  });
}

/** The same context as next to our own lineup, for a scouted opponent. */
export function TheirTactics({
  state,
  set,
  onSet,
}: {
  state: GameState;
  set: number | null;
  onSet: (set: number | null) => void;
}) {
  const rotations = useMemo(
    () =>
      opponentRotationRows(state, set).map(({ rotation, sideOut, breakPoint }) => ({
        rotation,
        won: sideOut.won + breakPoint.won,
        total: sideOut.total + breakPoint.total,
      })),
    [state, set],
  );
  const players = useMemo(() => playerRows(state, set), [state, set]);
  return (
    <section data-their-tactics aria-label={t('Statistics')} className="@container flex min-w-0 flex-col gap-4">
      <SetChips state={state} set={set} onSet={onSet} />
      <div className="grid grid-cols-3 gap-2 @md:grid-cols-6">
        {rotations.map(({ rotation, won, total }) => (
          <div
            key={rotation}
            className="flex min-w-0 flex-col gap-1.5 rounded-lg border border-line bg-card p-2 font-display leading-none font-bold tabular-nums"
          >
            <span className="text-mute">R{rotation}</span>
            <span className="text-xl leading-none">{pct(share(won, total))}</span>
            <span className="text-sm leading-none font-normal">{total ? `${won}:${total - won}` : '–'}</span>
          </div>
        ))}
      </div>
      <NumberTable
        head={['Player', 'Att #', 'K', 'Err', 'Eff', 'Rec #', 'Pos', 'Srv #', 'Ace', 'Srv err']}
        rows={players}
      />
    </section>
  );
}
