import { ActionRow } from '../shared/ui/SetupActionBar';
import { useRosterDialogFocus } from '../shared/ui/rosterDialogFocus';
import { confirmBackdropClass, compactDialog, dialogBackdrop } from '../shared/ui/overlayStyles';
import { buttonClass, primaryClass } from '../shared/ui/buttonStyles';
import type { Ref } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { t, type Lang } from '../shared/i18n/i18n';
import { useBackdropCancel } from '../shared/ui/useBackdropCancel';
import type { MatchConfirmation } from '../application/match/useMatchLifecycle';

export function ConfirmDialog({
  confirmState,
  confirmDialog,
  confirmBackdrop,
  cancelConfirm,
  onConfirm,
}: {
  confirmState: MatchConfirmation | null;
  confirmDialog: Ref<HTMLDivElement>;
  confirmBackdrop: ReturnType<typeof useBackdropCancel>;
  cancelConfirm: () => void;
  onConfirm: (confirmation: MatchConfirmation) => void;
}) {
  return (
    <AnimatePresence>
      {confirmState && (
        <div {...confirmBackdrop} className={confirmBackdropClass}>
          <motion.div
            ref={confirmDialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby="app-confirm-message"
            tabIndex={-1}
            onKeyDown={(event) => {
              if (event.key === 'Escape') cancelConfirm();
            }}
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.95, opacity: 0 }}
            className={`${compactDialog} space-y-5`}
          >
            <p id="app-confirm-message" className="text-base wrap-anywhere">
              {confirmState.message}
            </p>
            <ActionRow
              secondary={
                confirmState.confirmLabel !== 'OK' && (
                  <button onClick={cancelConfirm} className={`${buttonClass} flex-1`}>
                    {t('Cancel')}
                  </button>
                )
              }
            >
              <button onClick={() => onConfirm(confirmState)} className={`${primaryClass} flex-1`}>
                {confirmState.confirmLabel}
              </button>
            </ActionRow>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export function SettingsDialog({
  lang,
  changeLang,
  onEnd,
  onEnded,
  onClose,
}: {
  lang: Lang;
  changeLang: (lang: Lang) => void;
  onEnd?: (onEnded: () => void) => void;
  onEnded: () => void;
  onClose: () => void;
}) {
  const dialog = useRosterDialogFocus();
  const backdrop = useBackdropCancel(onClose);
  return (
    <div {...backdrop} className={dialogBackdrop}>
      <div
        ref={dialog}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={t('Settings')}
        className={`${compactDialog} space-y-3`}
      >
        <h2 className="font-display text-2xl font-bold uppercase">{t('Settings')}</h2>
        <div className="flex gap-2" role="group" aria-label={t('Language')}>
          {(['de', 'en'] as Lang[]).map((l) => (
            <button
              key={l}
              onClick={() => changeLang(l)}
              aria-pressed={lang === l}
              className={lang === l ? primaryClass : buttonClass}
            >
              {l}
            </button>
          ))}
        </div>
        {onEnd && (
          <button
            className={buttonClass}
            data-end-match
            onClick={() => {
              onClose();
              onEnd(onEnded);
            }}
          >
            {t('End match early')}
          </button>
        )}
        <ActionRow>
          <button onClick={onClose} className={buttonClass}>
            {t('Done')}
          </button>
        </ActionRow>
      </div>
    </div>
  );
}
