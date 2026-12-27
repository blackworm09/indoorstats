import { ChevronLeft } from 'lucide-react';
import { t } from '../../i18n';

/** Always at the top left, always one screen back. */
export const BackButton = ({ onBack }: { onBack: () => void }) => (
  <button
    type="button"
    data-screen-back
    onClick={onBack}
    aria-label={t('Back')}
    className="flex size-11 shrink-0 items-center justify-center rounded-lg border border-line text-ink"
  >
    <ChevronLeft className="size-5" aria-hidden="true" />
  </button>
);
