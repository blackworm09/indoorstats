import type { ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Home as HomeIcon, X } from 'lucide-react';
import { FullscreenButton } from './FullscreenButton';
import { t } from './i18n';

// IDS-134 R5: actions and roster warnings sit outside the scrolling content.
export function SetupActionBar({
  children,
  notice,
  navigation,
}: {
  children: ReactNode;
  notice?: ReactNode;
  navigation?: { back?: ReactNode };
}) {
  return (
    <footer
      data-setup-actions
      className={`shrink-0 border-t border-line bg-surface pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] ${
        navigation
          ? 'pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]'
          : 'px-4 sm:px-6'
      }`}
    >
      <div className={navigation ? 'space-y-2' : 'mx-auto max-w-5xl space-y-2'}>
        {navigation ? (
          <div className="grid grid-cols-[fit-content(45%)_minmax(0,1fr)] items-stretch gap-2 has-[>[data-roster-limit-warning]]:flex">
            <div className="col-start-1 flex min-w-0 flex-1 justify-start empty:hidden [&>button]:max-w-full [&>button]:wrap-anywhere">
              {navigation.back}
            </div>
            {notice}
            <div className="col-start-2 flex min-w-0 flex-1 justify-end [&>button]:max-w-full [&>button]:wrap-anywhere">
              {children}
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            {notice}
            <div className="flex min-w-0 flex-1 flex-wrap items-stretch gap-2">{children}</div>
          </div>
        )}
      </div>
    </footer>
  );
}

export function SetupLink({
  target,
  direction,
  teamName,
  arrowFirst = false,
  disabled,
  ...button
}: {
  target: string;
  direction: 'back' | 'forward';
  arrowFirst?: boolean;
  teamName?: string;
  onClick: () => void;
  disabled?: boolean;
  className: string;
}) {
  const label = teamName
    ? arrowFirst
      ? `${t(target)} \u00b7 ${teamName}`
      : t(direction === 'forward' ? 'Next \u00b7 {target} \u00b7 {team}' : 'Back \u00b7 {target} \u00b7 {team}', {
          target: t(target),
          team: teamName,
        })
    : t(target);
  const icon = 'size-5 shrink-0';
  return (
    <button
      disabled={disabled}
      {...button}
      type="button"
      className={`inline-flex items-center gap-2 text-start ${button.className}`}
    >
      {direction === 'back' && <ChevronLeft aria-hidden="true" className={icon} />}
      {direction === 'forward' && arrowFirst && <ChevronRight aria-hidden="true" className={icon} />}
      <span className="min-w-0 wrap-anywhere">{label}</span>
      {direction === 'forward' && !arrowFirst && <ChevronRight aria-hidden="true" className={icon} />}
    </button>
  );
}

export function SetupCancelButton({ onClose }: { onClose: () => void }) {
  return (
    <button
      type="button"
      onClick={onClose}
      aria-label={t('Cancel')}
      className="flex size-11 shrink-0 items-center justify-center rounded-lg border border-line"
    >
      <X aria-hidden="true" className="size-5" />
    </button>
  );
}

export function MatchHomeButton({ onHome }: { onHome: () => void }) {
  return (
    <button
      type="button"
      onClick={onHome}
      aria-label={t('Home')}
      data-pause-home
      className="flex size-11 shrink-0 items-center justify-center rounded-lg border border-line"
    >
      <HomeIcon aria-hidden="true" className="size-5" />
    </button>
  );
}

export function LineupHeader({
  children,
  onClose,
  onHome,
  clear,
}: {
  children: ReactNode;
  onClose: (() => void) | null;
  onHome?: () => void;
  clear?: { run: () => void; disabled: boolean };
}) {
  return (
    <header className="shrink-0 flex items-start justify-between gap-2 border-b border-line bg-surface px-4 py-2 sm:items-center sm:px-6">
      <h1 className="min-w-0 line-clamp-2 break-words font-display text-xl font-bold uppercase sm:text-2xl">
        {children}
      </h1>
      <div className="flex shrink-0 items-center gap-1 sm:gap-2">
        {clear && (
          <>
            <FullscreenButton />
            <button
              type="button"
              onClick={clear.run}
              disabled={clear.disabled}
              data-lineup-clear-all
              className="min-h-11 rounded-lg border border-line px-2 font-display font-bold uppercase disabled:opacity-40 sm:px-3"
            >
              {t('Clear all')}
            </button>
          </>
        )}
        {onHome ? <MatchHomeButton onHome={onHome} /> : onClose && <SetupCancelButton onClose={onClose} />}
      </div>
    </header>
  );
}
