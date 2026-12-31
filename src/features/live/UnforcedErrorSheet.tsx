import { useBackdropCancel } from '../../shared/ui/useBackdropCancel';
import { useRosterDialogFocus } from '../../shared/ui/rosterDialogFocus';
import { responsiveBackdrop, errorPanel } from '../../shared/ui/overlayStyles';
import { iconButton } from '../../shared/ui/buttonStyles';
import { useLayoutEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { X } from 'lucide-react';
import { t } from '../../shared/i18n/i18n';
import { InfoDot } from '../../shared/ui/InfoDot';
import { TONE_BORDER, TONE_CLASS } from '../../shared/ui/ratingScales';
import type { TeamSide } from '../../contracts/lineup';

// Hold a player on the live court: her unforced error. Subs, fixes and the libero live in the team sheet (Us / Them).
// One confirming tap, because the error ends the rally and gives away a point.
export function UnforcedErrorSheet({
  team,
  title,
  subtitle,
  onError,
  onClose,
}: {
  team: TeamSide;
  title: string;
  subtitle: string;
  onError: () => void;
  onClose: () => void;
}) {
  // Lifting the finger after a long press sends a tap that would land on the backdrop: ignore taps right after opening
  const openedAt = useRef(0);
  useLayoutEffect(() => {
    openedAt.current = Date.now();
  }, []);
  const own = team === 'own';
  const dialog = useRosterDialogFocus();
  const backdrop = useBackdropCancel(() => {
    if (Date.now() - openedAt.current > 500) onClose();
  });
  return (
    <div {...backdrop} className={responsiveBackdrop} data-error-sheet={team}>
      <motion.div
        ref={dialog}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 40, opacity: 0 }}
        transition={{ duration: 0.15 }}
        className={`${errorPanel} space-y-4`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div
              className={`truncate font-display text-3xl font-bold uppercase leading-none tracking-label-compact ${own ? 'text-primary' : 'text-secondary'}`}
            >
              {title}
            </div>
            <div className="mt-1 font-display text-xs font-semibold tracking-display text-mute">{subtitle}</div>
          </div>
          <button type="button" onClick={onClose} aria-label={t('Close')} className={iconButton}>
            <X className="size-5" />
          </button>
        </div>
        <div className="relative">
          <button
            type="button"
            onClick={onError}
            data-unforced-error
            className={`h-16 w-full rounded-xl font-display text-lg font-bold uppercase tracking-display ${TONE_CLASS.poor} ${TONE_BORDER.poor}`}
          >
            {t('Unforced error')}
          </button>
          <span className="absolute right-3.5 top-1/2 flex -translate-y-1/2">
            <InfoDot
              light
              text={
                own
                  ? t('Net touch, foot fault, double contact. +1 them. Pass and attacks so far stay recorded.')
                  : t('Net touch, foot fault, double contact. +1 us.')
              }
            />
          </span>
        </div>
      </motion.div>
    </div>
  );
}
