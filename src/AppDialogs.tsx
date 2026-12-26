import type { Ref } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { t, type Lang } from './i18n';
import { buttonClass, primaryClass } from './RosterEditor';
import type { useBackdropCancel } from './useBackdropCancel';
import type { MatchConfirmation } from './useMatchLifecycle';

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
        <div {...confirmBackdrop} className="fixed inset-0 z-[300] flex items-center justify-center p-6 bg-black/80">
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
            className="bg-surface border border-line p-6 rounded-2xl w-full max-w-sm space-y-5"
          >
            <p id="app-confirm-message" className="text-base wrap-anywhere">
              {confirmState.message}
            </p>
            <div className="flex gap-2">
              {confirmState.confirmLabel !== 'OK' && (
                <button
                  onClick={cancelConfirm}
                  className="flex-1 h-12 border border-line font-display font-bold uppercase text-sm tracking-[0.1em] rounded-lg"
                >
                  {t('Cancel')}
                </button>
              )}
              <button
                onClick={() => onConfirm(confirmState)}
                className="flex-1 h-12 bg-ink text-[#0D0F12] font-display font-bold uppercase text-sm tracking-[0.1em] rounded-lg"
              >
                {confirmState.confirmLabel}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export function SettingsDialog({
  lang,
  changeLang,
  onClose,
}: {
  lang: Lang;
  changeLang: (lang: Lang) => void;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-[100] bg-black/80 grid place-items-center p-5">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('Settings')}
        className="bg-surface text-ink border border-line rounded-xl p-5 space-y-3 w-full max-w-sm"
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
        <button onClick={onClose} className={buttonClass}>
          {t('Done')}
        </button>
      </div>
    </div>
  );
}
