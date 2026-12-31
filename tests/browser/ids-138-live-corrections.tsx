import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { courtState } from '../../src/domain/lineup/court';
import { emptyOppLineup } from '../../src/domain/lineup/opponentCourt';
import {
  correctScore,
  observeOpponentRotation,
  appendMatchEvent,
  applyOpponentEvent,
  updatePending,
} from '../../src/domain/match/matchEngine';
import { MatchHeader } from '../../src/features/live/MatchHeader';
import RallyView from '../../src/features/live/RallyView';
import { scoreForSet } from '../../src/domain/match/scoring';
import { makeGame } from '../fixtures/game';
import type { GameState } from '../../src/contracts/match';
import { setLang } from '../../src/shared/i18n/i18n';
import '../../src/app/index.css';

const noop = () => {};
let sequence = 0;
const eventId = () => ({ id: 'synthetic-' + ++sequence, timestamp: sequence });
const result = document.getElementById('result')!;
const mount = document.getElementById('mount')!;
setLang('en');
const fullScouting = new URLSearchParams(location.search).has('full');

function Fixture() {
  const [state, setState] = useState<GameState>(() => ({
    ...makeGame(),
    oppStartRotations: { 1: 3 },
    ...(fullScouting
      ? {
          oppScout: true,
          oppLineups: {
            1: {
              ...emptyOppLineup(),
              nums: ['11', '12', '13', '14', '15', '16'],
              roles: ['OH', 'MB', 'S', 'OH', 'MB', 'OPP'],
              capture: { kind: 'start' },
            },
          },
        }
      : {}),
  }));
  const score = scoreForSet(state.events, 1);
  const court = courtState(state, 1);
  return (
    <div className="h-[95vh] flex flex-col bg-background text-ink">
      <MatchHeader
        view="track"
        gameState={state}
        headerScore={score}
        analysisMode="quick"
        analysisSet={null}
        matchExists
        matchOver={false}
        needsOpponentLineup={false}
        pauseHome={noop}
        resumeTracking={noop}
        showAnalysis={noop}
        handleUndo={noop}
        redoLast={noop}
        canRedo={false}
        timeoutsUsed={() => 0}
        callTimeout={noop}
        openTeam={noop}
        adjustScore={(team, delta) => setState((prev) => correctScore(prev, team, delta, eventId()))}
      />
      <output id="score">
        {score.own}:{score.opponent}
      </output>
      <output id="serving">{court.serving}</output>
      <button
        data-fixture-rally
        onClick={() => setState((prev) => appendMatchEvent(prev, { kind: 'point', ...eventId(), set: 1, team: 'own' }))}
      >
        Observed point
      </button>
      <RallyView
        gameState={state}
        court={court}
        setPending={(p) => setState((prev) => updatePending(prev, p))}
        commitRally={noop}
        onSub={noop}
        onBack={noop}
        canBack={false}
        onRotate={(delta) =>
          setState((prev) => appendMatchEvent(prev, { kind: 'rotate', ...eventId(), set: 1, delta }))
        }
        onOpenLineup={noop}
        onFirstServe={noop}
        onOppEvent={(event) => setState((prev) => applyOpponentEvent(prev, event))}
        onOpponentRotation={(rotation) => setState((prev) => observeOpponentRotation(prev, 1, rotation, eventId()))}
        onDoubleSwitch={noop}
        onOpenOppLineup={noop}
        onLibero={noop}
        onFixLineup={noop}
        onFixOpponentLineup={noop}
      />
    </div>
  );
}

function check(condition: unknown, detail: string): asserts condition {
  if (!condition) throw new Error(detail);
}
function click(selector: string) {
  const target = mount.querySelector<HTMLElement>(selector);
  check(target && !(target instanceof HTMLButtonElement && target.disabled), 'Unavailable: ' + selector);
  flushSync(() => target.click());
}
function preview(team: 'own' | 'opponent') {
  return mount.querySelector<HTMLElement>('[data-rotation-preview="' + team + '"]');
}

try {
  flushSync(() => createRoot(mount).render(<Fixture />));
  const own = mount.querySelector('[data-court-bar="own"]')!;
  const opponent = mount.querySelector('[data-court-bar="opponent"]')!;
  check(own.getBoundingClientRect().left < opponent.getBoundingClientRect().left, 'team order');
  const ownButtons = own.querySelectorAll('button');
  const opponentButtons = opponent.querySelectorAll('button');
  check(
    Math.abs(ownButtons[0].getBoundingClientRect().left - own.getBoundingClientRect().left) < 1,
    'own group aligned left',
  );
  check(
    Math.abs(opponentButtons[2].getBoundingClientRect().right - opponent.getBoundingClientRect().right) < 1,
    'opponent group aligned right',
  );
  for (const buttons of [ownButtons, opponentButtons]) {
    for (let i = 1; i < buttons.length; i++) {
      check(
        buttons[i].getBoundingClientRect().left - buttons[i - 1].getBoundingClientRect().right <= 5,
        'rotation buttons are adjacent',
      );
    }
  }
  click('[data-opp-rot-plus]');
  check(preview('opponent'), 'opponent preview opens');
  const bounds = preview('opponent')!.getBoundingClientRect();
  check(bounds.left >= 0 && bounds.right <= document.documentElement.clientWidth, 'preview fits viewport');
  check(mount.querySelector('[data-opp-rotation]')?.textContent?.includes('R2'), 'first rotation');
  check(!mount.querySelector('[data-back]'), 'rating controls are hidden');
  click('[data-opp-rot-plus]');
  check(preview('opponent'), 'preview survives repeated rotation');
  check(mount.querySelector('[data-opp-rotation]')?.textContent?.includes('R1'), 'second rotation');
  click('[data-rotation-preview="opponent"] > div:last-child');
  check(!preview('opponent') && mount.querySelector('[data-back]'), 'bottom area dismisses and restores ratings');
  click('[data-score-change="own:1"]');
  check(mount.querySelector('#score')?.textContent === '1:0', 'plus adds a point');
  check(mount.querySelector('#serving')?.textContent === 'opponent', 'plus preserves service');
  check(mount.querySelector('[data-rotation]')?.textContent === 'R1', 'plus preserves rotation');
  click('[data-fixture-rally]');
  check(mount.querySelector('#serving')?.textContent === 'own', 'regular point changes service');
  click('[data-court-bar="own"] > button:last-child');
  check(preview('own'), 'own preview opens while opponent displayed');
  click('[data-rotation-preview="own"]');
  check(!preview('own'), 'field tap closes own preview');
  click('[data-court-bar="own"] > button:first-child');
  check(preview('own'), 'own preview reopens');
  click('[data-live-court]');
  check(!preview('own'), 'right-side padding also closes preview');
  click('[data-score-change="own:-1"]');
  check(mount.querySelector('#score')?.textContent === '1:0', 'minus subtracts a point');
  check(mount.querySelector('#serving')?.textContent === 'own', 'minus preserves service');
  click('[data-score-change="own:-1"]');
  check(mount.querySelector('#score')?.textContent === '0:0', 'second minus subtracts a point');
  check((mount.querySelector('[data-score-change="own:-1"]') as HTMLButtonElement).disabled, 'underflow prevented');
  result.textContent = 'IDS-138 PASS';
} catch (error) {
  result.textContent = 'IDS-138 FAIL: ' + String(error);
  console.error(error);
}
