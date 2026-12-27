import type { ReactNode } from 'react';
import type { Share } from '../../domain/analysis/firstBall';
import { t } from '../../i18n';
import { formatPercent as pct } from '../../shared/ui/formatPercent';
import type { TeamSide } from '../../types';
import { lowSample } from '../analysis/quickData';
import type { DetailData } from './detailData';
import { type Cell, type Column, DetailTable, PersonLabel, type Row, type Tone } from './DetailTable';

interface Marking {
  isMarked: (id: string) => boolean;
  pick: (id: string) => void;
}
type Props = { data: DetailData; team: TeamSide } & Marking;

const col = (label: string, group = false): Column => ({ id: label, label, group });
const count = (value: number): Cell => (value ? { value } : { value: '·', tone: 'mute' });
const signed = (value: number): Cell => ({
  value: value > 0 ? `+${value}` : value < 0 ? `−${-value}` : '0',
  tone: value > 0 ? 'good' : value < 0 ? 'bad' : '',
});
const toned = (value: number | null, sample: number, good: number, bad: number): Tone =>
  value === null || lowSample(sample) ? 'mute' : value >= good ? 'good' : value < bad ? 'bad' : '';
const share = (part: number, total: number) => (total ? part / total : null);
const rate = (value: number | null, total: number): Cell => ({
  value: pct(value),
  tone: lowSample(total) ? 'mute' : '',
});

// Same limits as everywhere else: attack 25% and 0%, positive passes 50% and 35% (see Impact).
const efficiency = (value: number | null, total: number): Cell => ({
  value: pct(value),
  tone: toned(value, total, 0.25, 0),
});
const situation = ({ eff, total }: { eff: number | null; total: number }): Cell =>
  total ? { ...efficiency(eff, total), sample: total } : count(0);

const people = (props: Props, rows: { id: string }[], cells: (index: number) => Cell[]): Row[] =>
  rows.map(({ id }, index) => ({
    id: id || 'unknown',
    label: <PersonLabel person={props.data.person(id)} team={props.team} onPick={() => props.pick(id)} />,
    cells: cells(index),
    marked: props.isMarked(id),
  }));
const teamRow = (cells: Cell[], label = 'Team'): Row => ({
  id: 'team',
  label: <span className="uppercase">{t(label)}</span>,
  cells,
});

function Attack(props: Props) {
  const { attack, attackTeam } = props.data;
  const cells = ({ total, kills, errors, blocked, situations }: typeof attackTeam): Cell[] => [
    count(total),
    count(kills),
    count(errors),
    count(blocked),
    rate(share(kills, total), total),
    efficiency(share(kills - errors - blocked, total), total),
    situation(situations.in),
    situation(situations.out),
    situation(situations.transition),
  ];
  return (
    <DetailTable
      team={props.team}
      head="Player"
      columns={[
        ...['#', 'K', 'Err', 'Blk', 'K%', 'Eff'].map((label) => col(label)),
        col('In system', true),
        col('Out of system'),
        col('Transition'),
      ]}
      rows={people(props, attack, (index) => cells(attack[index]))}
      total={teamRow(cells(attackTeam))}
    />
  );
}

function Setter(props: Props) {
  const { setter, setters, person } = props.data;
  const { rows, team, rotations } = setter;
  const name = (id: string) => person(id).name || person(id).number;
  const pair = (part: { count: number; share: number | null }): Cell[] => [
    count(part.count),
    part.count ? { value: pct(part.share) } : count(0),
  ];
  const all = (total: number) => pair({ count: total, share: 1 });
  const touches = setters.reduce((sum, row) => sum + row.total, 0);
  const assists = setters.reduce((sum, row) => sum + row.assists, 0);
  return (
    <div className="flex flex-wrap gap-x-14 gap-y-6">
      <DetailTable
        team={props.team}
        head="Player"
        columns={[
          { id: 'good', label: '# +' },
          { id: 'goodShare', label: 'Share' },
          { id: 'ok', label: '!', group: true },
          { id: 'okShare', label: 'Share' },
        ]}
        rows={people(props, rows, (index) => [...pair(rows[index].good), ...pair(rows[index].ok)])}
        total={teamRow([...all(team.good), ...all(team.ok)])}
      />
      <DetailTable
        team={props.team}
        head="Rot"
        columns={['# +', 'Most set', 'Share'].map((label) => col(label))}
        rows={rotations.map(({ rotation, total, top, share: part }) => {
          const tone = lowSample(total) ? 'mute' : '';
          return {
            id: `R${rotation}`,
            label: `R${rotation}`,
            cells: [
              { ...count(total), tone },
              { value: top.length && top.length < 3 ? top.map(name).join(', ') : '·', tone },
              { value: top.length && top.length < 3 ? pct(part) : '·', tone },
            ],
          };
        })}
      />
      {setters.length > 0 && (
        <DetailTable
          team={props.team}
          head="Setter"
          columns={['# +', 'Assists', 'Eff'].map((label) => col(label))}
          rows={people(props, setters, (index) => {
            const row = setters[index];
            return [count(row.total), count(row.assists), efficiency(row.eff, row.total)];
          })}
          total={
            setters.length > 1
              ? teamRow([
                  count(touches),
                  count(assists),
                  efficiency(
                    share(
                      setters.reduce((sum, row) => sum + (row.eff ?? 0) * row.total, 0),
                      touches,
                    ),
                    touches,
                  ),
                ])
              : undefined
          }
        />
      )}
    </div>
  );
}

function Figure({ label, value, detail, tone = '' }: { label: string; value: string; detail: string; tone?: string }) {
  return (
    <div className="whitespace-nowrap font-display font-bold tabular-nums">
      <div className="text-sm text-mute">{t(label)}</div>
      <span className={`text-2xl leading-none sm:text-3xl ${tone}`}>{value}</span>{' '}
      <span className="text-sm text-mute">{detail}</span>
    </div>
  );
}
export const ShareFigure = ({ label, value }: { label: string; value: Share | null }) => (
  <Figure
    label={label}
    value={pct(value ? share(value.won, value.total) : null)}
    detail={value?.total ? `${value.won}/${value.total}` : ''}
  />
);

const TEXT: Partial<Record<Tone, string>> = { good: 'text-good', bad: 'text-bad', mute: 'text-mute' };
function Reception(props: Props) {
  const { reception, receptionTeam, attackTeam } = props.data;
  const cells = ({ total, errors, positive, perfect }: typeof receptionTeam): Cell[] => [
    count(total),
    count(errors),
    { value: pct(share(positive, total)), tone: toned(share(positive, total), total, 0.5, 0.35) },
    rate(share(perfect, total), total),
  ];
  const first = [
    { label: '# +', ...attackTeam.situations.in },
    { label: '! −', ...attackTeam.situations.out },
  ];
  return (
    <div className="flex flex-wrap gap-x-8 gap-y-5">
      <DetailTable
        team={props.team}
        head="Player"
        columns={['#', 'Err', 'Pos', 'Perf'].map((label) => col(label))}
        rows={people(props, reception, (index) => cells(reception[index]))}
        total={teamRow(cells(receptionTeam))}
      />
      <div className="flex flex-col gap-3">
        <h3 className="font-display text-sm font-bold uppercase text-mute">{t('First attack Eff')}</h3>
        {first.map(({ label, eff, total }) => (
          <Figure
            key={label}
            label={label}
            value={pct(eff)}
            detail={t('{n} balls', { n: total })}
            tone={TEXT[toned(eff, total, 0.25, 0)]}
          />
        ))}
      </div>
    </div>
  );
}

function Serve(props: Props & { link: ReactNode }) {
  const { serve } = props.data;
  const sum = (key: 'total' | 'aces' | 'errors') => serve.reduce((total, row) => total + row[key], 0);
  return (
    <>
      <DetailTable
        team={props.team}
        head="Player"
        columns={['#', 'Ace', 'Err'].map((label) => col(label))}
        rows={people(props, serve, (index) => {
          const { total, aces, errors } = serve[index];
          return [count(total), count(aces), count(errors)];
        })}
        total={teamRow([count(sum('total')), count(sum('aces')), count(sum('errors'))])}
      />
      {props.link}
    </>
  );
}

function Rotations({ data, team }: Props) {
  const cells = ({ won, total, sideOut, breakPoint }: Omit<DetailData['rotations'][number], 'rotation'>): Cell[] => [
    { value: `${won}:${total - won}` },
    signed(2 * won - total),
    ...[sideOut, breakPoint].map((part) => rate(share(part.won, part.total), part.total)),
  ];
  const { rotations } = data;
  const sum = (line: (row: (typeof rotations)[number]) => Share): Share => ({
    won: rotations.reduce((n, row) => n + line(row).won, 0),
    total: rotations.reduce((n, row) => n + line(row).total, 0),
  });
  return (
    <DetailTable
      team={team}
      head="Rot"
      columns={['Points', '+/−', 'Side-out', 'Break'].map((label) => col(label))}
      rows={[...rotations]
        .sort((a, b) => a.rotation - b.rotation)
        .map((row) => ({ id: `R${row.rotation}`, label: `R${row.rotation}`, cells: cells(row) }))}
      total={teamRow(
        cells({ ...sum((row) => row), sideOut: sum((row) => row.sideOut), breakPoint: sum((row) => row.breakPoint) }),
        'All',
      )}
    />
  );
}

function Points(props: Props) {
  const { rows, team } = props.data.points;
  const cells = (row: Omit<typeof team, 'blocks'>, blocks: number) => [
    count(row.kills),
    count(row.aces),
    count(blocks),
    count(row.total),
    signed(row.balance),
  ];
  return (
    <DetailTable
      team={props.team}
      head="Player"
      columns={['ATT', 'Ace', 'Blk', 'Total', '+/−'].map((label) => col(label))}
      rows={people(props, rows, (index) => cells(rows[index], 0))}
      total={teamRow(cells(team, team.blocks))}
    />
  );
}

/** One table per section. US and THEM are the same page with other data. */
export const detailTables = (props: Props, link: ReactNode) => ({
  attack: <Attack {...props} />,
  setter: <Setter {...props} />,
  reception: <Reception {...props} />,
  serve: <Serve {...props} link={link} />,
  rotations: <Rotations {...props} />,
  points: <Points {...props} />,
});
