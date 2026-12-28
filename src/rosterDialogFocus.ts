import { useLayoutEffect, useRef } from 'react';

const controls = 'button, input, select, textarea, a[href], summary, [tabindex]';

function tabbable(dialog: HTMLElement) {
  return Array.from(dialog.querySelectorAll<HTMLElement>(controls)).filter(
    (el) =>
      el.tabIndex >= 0 &&
      !el.matches(':disabled,[type=hidden]') &&
      !el.closest('[inert],[hidden]') &&
      el.getClientRects().length > 0,
  );
}

function focusFirst(dialog: HTMLElement) {
  (tabbable(dialog)[0] ?? dialog).focus({ preventScroll: true });
}

// IDS-125 B04: only the top roster dialog may receive focus.
export function useRosterDialogFocus(active = true, screen?: string) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!active || !dialog) return;

    const opener = document.activeElement;
    const keepFocus = (event: FocusEvent) => {
      if (
        !dialog.closest('[inert]') &&
        !dialog.querySelector('dialog:modal') &&
        event.target instanceof Node &&
        !dialog.contains(event.target)
      )
        focusFirst(dialog);
    };

    const wrapTab = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.key !== 'Tab' ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        dialog.querySelector('dialog:modal') ||
        dialog.closest('[inert]')
      )
        return;
      const items = tabbable(dialog);
      const current = items.findIndex((item) => item === document.activeElement);
      if (current < 0 || (event.shiftKey ? current === 0 : current === items.length - 1)) {
        event.preventDefault();
        (items[event.shiftKey ? items.length - 1 : 0] ?? dialog).focus();
      }
    };

    document.addEventListener('focusin', keepFocus);
    document.addEventListener('keydown', wrapTab);
    return () => {
      document.removeEventListener('focusin', keepFocus);
      document.removeEventListener('keydown', wrapTab);
      queueMicrotask(() => {
        if (
          opener instanceof HTMLElement &&
          opener.isConnected &&
          !opener.closest('[inert]') &&
          (document.activeElement === document.body || dialog.contains(document.activeElement))
        ) {
          opener.focus({ preventScroll: true });
        }
      });
    };
  }, [active]);

  // Internal screens share one dialog and one opener. Only the close cleanup restores it.
  useLayoutEffect(() => {
    if (active && ref.current) focusFirst(ref.current);
  }, [active, screen]);

  return ref;
}
