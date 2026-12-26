import { useEffect, useState } from 'react';
import { Maximize, Minimize } from 'lucide-react';
import { t } from './i18n';

export function FullscreenButton() {
  const [available, setAvailable] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    function sync() {
      setAvailable(
        document.fullscreenEnabled === true &&
          typeof document.documentElement.requestFullscreen === 'function' &&
          typeof document.exitFullscreen === 'function',
      );
      setFullscreen(!!document.fullscreenElement);
    }
    sync();
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);

  async function toggle() {
    setFailed(false);
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      setFailed(true);
    }
  }

  const label = t(!available ? 'Fullscreen unavailable' : fullscreen ? 'Exit fullscreen' : 'Enter fullscreen');
  return (
    <span className="shrink-0">
      <button
        type="button"
        data-fullscreen
        aria-label={label}
        aria-pressed={fullscreen}
        title={label}
        disabled={!available}
        onClick={toggle}
        className="inline-flex size-11 items-center justify-center rounded-lg border border-line text-ink focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-40"
      >
        {fullscreen ? (
          <Minimize aria-hidden="true" className="size-5" />
        ) : (
          <Maximize aria-hidden="true" className="size-5" />
        )}
      </button>
      {failed && (
        <span role="alert" className="sr-only">
          {t('Fullscreen could not be changed.')}
        </span>
      )}
    </span>
  );
}
