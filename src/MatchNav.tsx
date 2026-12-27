import { Home as HomeIcon } from 'lucide-react';
import { t } from './i18n';
import { BackButton } from './shared/ui/BackButton';
import type { MatchView, useMatchResume } from './useMatchResume';

type Props = Pick<
  ReturnType<typeof useMatchResume>,
  'analysisMode' | 'pauseHome' | 'resumeTracking' | 'showAnalysis'
> & {
  view: MatchView;
  liveAvailable: boolean;
  back?: () => void;
};

export function MatchNav({ view, analysisMode, liveAvailable, back, pauseHome, resumeTracking, showAnalysis }: Props) {
  return (
    <nav className="flex w-full min-w-0 items-stretch gap-1 sm:w-auto sm:gap-2">
      {back && <BackButton onBack={back} />}
      <button
        onClick={pauseHome}
        data-nav="home"
        aria-label={t('Home')}
        className="w-11 min-h-11 shrink-0 rounded-lg border border-line flex items-center justify-center text-mute"
      >
        <HomeIcon className="w-5 h-5" />
      </button>
      {(
        [
          { id: 'track', label: 'Live', short: 'Live', active: view === 'track', select: resumeTracking },
          {
            id: 'quick',
            label: 'Quick Analysis',
            short: 'Quick',
            active: view === 'report' && analysisMode === 'quick',
            select: () => showAnalysis('quick'),
          },
          {
            id: 'detail',
            label: 'Detail Analysis',
            short: 'Detail',
            active: view === 'report' && analysisMode === 'detail',
            select: () => showAnalysis('detail'),
          },
        ] as const
      ).map(({ id, label, short, active, select }) => (
        <button
          key={id}
          onClick={select}
          data-nav={id}
          aria-current={active ? 'page' : undefined}
          disabled={id === 'track' && !liveAvailable}
          className={`min-h-11 min-w-0 grow rounded-lg sm:grow-0 border px-1.5 sm:px-3 font-display font-bold uppercase leading-tight tracking-wide text-sm disabled:opacity-40 [overflow-wrap:anywhere] ${active ? 'border-ink text-ink' : 'border-line text-mute'}`}
        >
          <span className="sm:hidden">{t(short)}</span>
          <span className="hidden sm:inline">{t(label)}</span>
        </button>
      ))}
    </nav>
  );
}
