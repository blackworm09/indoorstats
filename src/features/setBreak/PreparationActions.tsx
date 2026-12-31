import { t } from '../../shared/i18n/i18n';
import { SetupActionBar, SetupLink } from '../../shared/ui/SetupActionBar';
import { labeledButton } from '../../shared/ui/buttonStyles';

export type PreparationNavigation = {
  set: number;
  backLabel: string;
  ready: boolean;
  onStart: () => void;
  onBack: () => void;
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
  return (
    <SetupActionBar
      secondary={
        <SetupLink data-screen-back target={backLabel} direction="back" onClick={onBack} className={labeledButton} />
      }
    >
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
