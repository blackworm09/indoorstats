import { labeledButton } from './buttonStyles';
import { ChevronLeft } from 'lucide-react';
import { t } from '../i18n/i18n';

/** Go back one screen. Workflows place this in the secondary slot, standalone views in the header. */
export const BackButton = ({ onBack, target }: { target: string; onBack: () => void }) => (
  <button
    type="button"
    data-screen-back
    onClick={onBack}
    className={`${labeledButton} flex items-center gap-1 text-ink max-sm:px-1`}
  >
    <ChevronLeft className="size-5 shrink-0" aria-hidden="true" />
    {t(target)}
  </button>
);
