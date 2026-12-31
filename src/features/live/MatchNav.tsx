import { buttonBase, iconButton, neutralChoice } from '../../shared/ui/buttonStyles';
import { Home as HomeIcon } from 'lucide-react';
import { t } from '../../shared/i18n/i18n';
import { BackButton } from '../../shared/ui/BackButton';
import type { MatchView, useMatchResume } from '../../application/resume/useMatchResume';

type Props = Pick<
  ReturnType<typeof useMatchResume>,
  'analysisMode' | 'pauseHome' | 'resumeTracking' | 'showAnalysis'
> & {
  view: MatchView;
  liveAvailable: boolean;
  backTarget?: string;
  back?: () => void;
};

export function MatchNav({
  view,
  analysisMode,
  liveAvailable,
  backTarget,
  back,
  pauseHome,
  resumeTracking,
  showAnalysis,
}: Props) {
  return (
    <nav className="flex flex-wrap w-full min-w-0 items-stretch gap-1 sm:w-auto sm:gap-2">
      {back && <BackButton target={backTarget ?? 'Live'} onBack={back} />}
      <button onClick={pauseHome} data-nav="home" aria-label={t('Home')} className={`${iconButton} text-mute`}>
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
      )
        .filter(({ id }) => id !== 'track' || liveAvailable)
        .map(({ id, label, short, active, select }) => (
          <button
            key={id}
            onClick={select}
            data-nav={id}
            aria-current={active ? 'page' : undefined}
            className={`${buttonBase} min-h-control min-w-0 grow sm:grow-0 border px-1.5 sm:px-3 leading-tight text-sm ${neutralChoice(active)}`}
          >
            <span className="sm:hidden">{t(short)}</span>
            <span className="hidden sm:inline">{t(label)}</span>
          </button>
        ))}
    </nav>
  );
}
