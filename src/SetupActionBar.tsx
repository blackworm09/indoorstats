import { headerFrame, headerTitle } from './shared/ui/layoutStyles';
import { tightButton, iconButton } from './shared/ui/buttonStyles';
import type { ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Home as HomeIcon, X } from 'lucide-react';
import { FullscreenButton } from './FullscreenButton';
import { t } from './i18n';

type ActionProps = {
  secondary?: ReactNode;
  notice?: ReactNode;
  children: ReactNode;
};

// DOM and visual order agree. Primary actions always align right.
export function ActionRow({ secondary, notice, children }: ActionProps) {
  const group =
    'flex min-w-0 flex-wrap items-stretch gap-2 empty:hidden [&>button]:max-w-full [&>button]:wrap-anywhere';
  return (
    <div
      data-action-row
      className="flex items-center justify-between gap-2 has-[>[data-roster-limit-warning]]:[&>[data-action-slot=secondary]]:flex-1"
    >
      <div data-action-slot="secondary" className={`${group} max-w-secondary-actions justify-start`}>
        {secondary}
      </div>
      {notice}
      <div data-action-slot="primary" className={`${group} flex-1 justify-end`}>
        {children}
      </div>
    </div>
  );
}

// IDS-134 R5: actions and roster warnings sit outside the scrolling content.
export function SetupActionBar(props: ActionProps) {
  return (
    <footer data-setup-actions className="action-insets shrink-0 border-t border-line bg-surface">
      <ActionRow {...props} />
    </footer>
  );
}

export function ClearLineupButton({ onClear, disabled }: { onClear: () => void; disabled: boolean }) {
  return (
    <button
      type="button"
      onClick={onClear}
      disabled={disabled}
      data-lineup-clear-all
      className={`${tightButton} min-w-0 self-end px-2 sm:px-3`}
    >
      {t('Clear all')}
    </button>
  );
}

// Short destinations keep the workflow readable when two steps share a phone footer.
const shortSteps: Record<string, string> = {
  'Match details': 'Match info',
  'Own match roster': 'Own roster',
  'Opponent match roster': 'Their roster',
  'Own starting lineup': 'Own Starting 6',
  'Opponent starting lineup': 'Opponent Starting 6',
  'Opponent rotation': 'Their rotation',
};

export function SetupLink({
  target,
  direction,
  teamName,
  disabled,
  ...button
}: {
  target: string;
  direction: 'back' | 'forward';
  teamName?: string;
  onClick: () => void;
  disabled?: boolean;
  className: string;
}) {
  const label = teamName ? t(target) + ' \u00b7 ' + teamName : t(target);
  const short = shortSteps[target] ?? target;
  const icon = 'size-5 shrink-0';
  return (
    <button
      disabled={disabled}
      {...button}
      type="button"
      className={`inline-flex items-center gap-2 text-start max-sm:gap-1 max-sm:px-1 ${button.className}`}
    >
      {direction === 'back' && <ChevronLeft aria-hidden="true" className={icon} />}
      {direction === 'forward' && <ChevronRight aria-hidden="true" className={icon} />}
      {teamName || short !== target ? (
        <>
          <span className="hidden min-w-0 wrap-anywhere sm:inline">{label}</span>
          <span className="min-w-0 wrap-anywhere sm:hidden">{t(short)}</span>
        </>
      ) : (
        <span className="min-w-0 wrap-anywhere">{label}</span>
      )}
    </button>
  );
}

export function SetupCancelButton({ onClose }: { onClose: () => void }) {
  return (
    <button type="button" onClick={onClose} aria-label={t('Cancel')} className={iconButton}>
      <X aria-hidden="true" className="size-5" />
    </button>
  );
}

export function MatchHomeButton({ onHome }: { onHome: () => void }) {
  return (
    <button type="button" onClick={onHome} aria-label={t('Home')} data-pause-home className={iconButton}>
      <HomeIcon aria-hidden="true" className="size-5" />
    </button>
  );
}

export function LineupHeader({
  children,
  onHome,
  fullscreen,
}: {
  children: ReactNode;
  onHome?: () => void;
  fullscreen: boolean;
}) {
  return (
    <header className={headerFrame}>
      {onHome && <MatchHomeButton onHome={onHome} />}
      <h1 className={`${headerTitle} flex-1 line-clamp-2 uppercase`}>{children}</h1>
      {fullscreen && <FullscreenButton />}
    </header>
  );
}
