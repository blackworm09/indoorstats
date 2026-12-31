import { t } from '../../i18n';
import { SetupActionBar, SetupLink } from '../../SetupActionBar';
import { labeledButton } from '../../shared/ui/buttonStyles';

export type PreparationNavigation = {
  set: number;
  backLabel: string;
  ready: boolean;
  onStart: () => void;
  onBack: () => void;
  /** IDS-195: the lineup still missing before Start set, so the forward action never disappears. */
  missing?: { target: string; notice?: string; onGo: () => void };
};

type EditorActions = {
  confirmTarget?: string;
  onConfirm: () => void;
  canConfirm: boolean;
};

// The editor owns its draft. The same row advances the workflow from every preparation tab.
export function PreparationActions({
  navigation,
  editor,
}: {
  navigation: PreparationNavigation;
  editor?: EditorActions;
}) {
  const { backLabel, set, ready, onStart, onBack } = navigation;
  const primary = `${labeledButton} border-ink bg-ink text-background`;
  const missing = ready || editor ? undefined : navigation.missing;
  return (
    <SetupActionBar
      secondary={
        // One button when back and forward lead to the same lineup.
        missing?.target !== backLabel && (
          <SetupLink data-screen-back target={backLabel} direction="back" onClick={onBack} className={labeledButton} />
        )
      }
      notice={
        missing?.notice && (
          <p
            data-lineup-missing
            className="min-w-0 wrap-anywhere rounded-lg border border-yellow-300/50 bg-yellow-300/10 px-2 py-1 text-xs text-yellow-300 sm:text-sm"
          >
            {t(missing.notice)}
          </p>
        )
      }
    >
      {missing && (
        <SetupLink
          data-next-lineup
          target={missing.target}
          direction="forward"
          onClick={missing.onGo}
          className={primary}
        />
      )}
      {ready && (
        <SetupLink
          data-start-set
          target={t('Start set {n}', { n: set })}
          direction="forward"
          onClick={onStart}
          className={primary}
        />
      )}
      {editor &&
        (editor.confirmTarget ? (
          <SetupLink
            data-lineup-confirm
            direction="forward"
            target={editor.confirmTarget}
            disabled={!editor.canConfirm}
            onClick={editor.onConfirm}
            className={primary}
          />
        ) : (
          <button
            type="button"
            data-lineup-confirm
            disabled={!editor.canConfirm}
            onClick={editor.onConfirm}
            className={primary}
          >
            {t('Confirm lineup')}
          </button>
        ))}
    </SetupActionBar>
  );
}
