import { reportCard, sectionTitle } from '../../shared/ui/statisticsStyles';
import { useMemo, type ReactNode } from 'react';
import AnalysisHeader from '../analysis/AnalysisHeader';
import { LayoutControls, LayoutSlot, useAnalysisLayout } from '../analysis/AnalysisLayout';
import { t } from '../../shared/i18n/i18n';
import { analysisSets } from '../../domain/analysis/quickAnalysis';
import type { GameState } from '../../contracts/match';
import type { TeamSide } from '../../contracts/lineup';
import { isScouted } from '../../domain/analysis/analysisRules';
import { SetHistory } from '../analysis/SetHistory';
import { DetailBar } from './DetailBar';
import { type DetailData, detailData } from './detailData';
import { DetailOverview } from './DetailOverview';
import { decidedBy } from './detailRallies';
import { detailTables } from './DetailTables';
import { type DetailTarget, isPosition, SECTIONS, type SectionId } from './detailTarget';
import { useDetail } from './useDetail';

const LAYOUT_KEY = 'indoorstats_detail_layout';
const OLDER = ['history', 'impact'] as const;
export type OlderCard = (typeof OLDER)[number];
export interface Marks {
  isMarked: (playerId: string) => boolean;
  isDecisive?: (eventId: string) => boolean; // set while someone is marked
}
const ORDER = [...SECTIONS.map(({ id }) => id), ...OLDER];
const WIDE = { attack: true, attackRotations: true, setter: true, rallies: true };
const OUTLINE = { own: 'outline-2 outline-primary', opponent: 'outline-2 outline-secondary' } as const;
const OTHER_RECEPTION = { own: 'Their reception', opponent: 'Our reception' } as const;
const TITLE = { own: 'text-primary', opponent: 'text-secondary' } as const;

function Section({
  id,
  title,
  color = '',
  scope,
  outline,
  children,
}: {
  id: SectionId;
  title: string;
  color?: string;
  scope?: string;
  outline: string;
  children: ReactNode;
}) {
  return (
    <section
      data-section={id}
      data-outlined={outline ? '' : undefined}
      aria-labelledby={`detail-${id}`}
      className={`${reportCard} scroll-mt-32 lg:scroll-mt-18 ${outline}`}
    >
      <h2 id={`detail-${id}`} className={`${sectionTitle} ${color}`}>
        {t(title)}
        {scope && <span className="ml-2.5 text-detail text-mute">{scope}</span>}
      </h2>
      {children}
    </section>
  );
}

/** A tapped name marks one player, a position marks everyone who plays it. */
function marking(marked: string | null, data: DetailData) {
  const person = marked && !isPosition(marked) ? data.person(marked) : null;
  return {
    isMarked: (id: string) => marked !== null && (marked === id || data.person(id).role === marked),
    markedName: person && (person.name || `#${person.number}`),
  };
}

/** Their serve is our reception and the other way round. */
function OtherReception({ team, onOpen }: { team: TeamSide; onOpen: (other: TeamSide) => void }) {
  const other = team === 'own' ? 'opponent' : 'own';
  return (
    <button
      type="button"
      data-other-reception
      onClick={() => onOpen(other)}
      className={`min-h-control self-start font-display font-bold underline ${TITLE[other]}`}
    >
      {t(OTHER_RECEPTION[team])} ›
    </button>
  );
}

type Props = {
  gameState: GameState;
  setFilter: number | null;
  onSetFilter: (set: number | null) => void;
  selector?: ReactNode;
  target?: DetailTarget;
  older: (marks: Marks) => Record<OlderCard, ReactNode>; // about the match from our side, only on US
};

/** IDS-213: Detail answers "why did it happen, what do we train?". US and THEM share one layout. */
export function DetailPage({ gameState, setFilter, onSetFilter, selector, target, older }: Props) {
  const { page, team, showTeam, marked, mark, jump, outlined } = useDetail(target);
  const data = useMemo(() => detailData(gameState, setFilter, team), [gameState, setFilter, team]);
  const deciders = useMemo(() => decidedBy(gameState, team), [gameState, team]);
  const saved = useAnalysisLayout<string>(LAYOUT_KEY, ORDER, WIDE);
  const own = team === 'own';
  const scouted = isScouted(gameState);
  const empty = !own && !scouted;
  const layout = { ...saved, editing: saved.editing && own }; // arranged on US, THEM follows

  const { isMarked, markedName } = marking(marked, data);
  const link = scouted && <OtherReception team={team} onOpen={(other) => showTeam(other, 'reception')} />;
  const isDecisive = marked ? (event: string) => !!deciders.get(event)?.some(isMarked) : undefined;
  const rallies = (
    <SetHistory
      state={gameState}
      sets={setFilter === null ? analysisSets(gameState) : [setFilter]}
      marked={isDecisive}
    />
  );
  const sections = { ...detailTables({ data, team, isMarked, pick: mark }, link), rallies };
  const outline = (id: SectionId) => (outlined === id ? OUTLINE[team] : '');
  const cards: Record<string, ReactNode> = {
    ...Object.fromEntries(
      SECTIONS.map(({ id, title }) => [
        id,
        <Section
          key={id}
          id={id}
          title={title}
          color={TITLE[team]}
          scope={id === 'setter' && setFilter !== null ? t('Match') : undefined}
          outline={outline(id)}
        >
          {sections[id]}
        </Section>,
      ]),
    ),
    ...(own && older({ isMarked, isDecisive })),
  };

  return (
    <div ref={page} data-detail={team} className="flex flex-col gap-3">
      <AnalysisHeader gameState={gameState} setFilter={setFilter} onSetFilter={onSetFilter}>
        {own && <LayoutControls layout={layout} />}
        {selector}
      </AnalysisHeader>
      <DetailBar
        team={team}
        onTeam={showTeam}
        empty={empty}
        onJump={jump}
        marked={marked}
        markedName={markedName}
        onMark={mark}
      />
      {empty ? (
        <p className="py-10 text-center text-mute">{t('No data yet.')}</p>
      ) : (
        <>
          <Section id="overview" title="Overview" outline={outline('overview')}>
            <DetailOverview state={gameState} set={setFilter} team={team} data={data} />
          </Section>
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2" data-layout={layout.editing ? 'edit' : 'view'}>
            {layout.order.map(
              (id, index) =>
                cards[id] && (
                  <LayoutSlot key={id} id={id} index={index} layout={layout}>
                    {cards[id]}
                  </LayoutSlot>
                ),
            )}
          </div>
        </>
      )}
    </div>
  );
}
