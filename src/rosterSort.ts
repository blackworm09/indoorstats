import { useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { Player } from './types';

function numberKey(value: string): number {
  const number = value.trim();
  return /^\d+$/.test(number) && Number.isFinite(Number(number))
    ? Number(number)
    : Infinity;
}

// IDS-80: Sort the presentation, never the stored roster.
// Original order matters for lineup and libero defaults.
export function sortRosterRows(
  players: readonly Player[],
  lockedNumbers: ReadonlyMap<string, string> = new Map(),
) {
  return players
    .map((player, originalIndex) => ({
      player,
      originalIndex,
      key: numberKey(lockedNumbers.get(player.id) ?? player.number),
    }))
    .sort((a, b) => a.key - b.key || a.originalIndex - b.originalIndex);
}

export function useRosterSort(
  players: readonly Player[],
  open: boolean,
  teamId: string,
) {
  const [locked, setLocked] = useState<Map<string, string>>(
    () => new Map(),
  );
  const pending = useRef(new Map<string, HTMLElement | null>());
  const pointer = useRef<number | null>(null);
  const pointerTarget = useRef<Element | null>(null);
  const timer = useRef<number | null>(null);
  const restore = useRef<{
    focus: HTMLElement | null;
    row: HTMLElement | null;
    selection: [number, number] | null;
  } | null>(null);

  function cancelTimer() {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
  }

  function flushPending() {
    timer.current = null;
    pointer.current = null;

    const target = pointerTarget.current;
    pointerTarget.current = null;

    if (!pending.current.size) return;

    const entries = Array.from(pending.current.entries());
    pending.current.clear();

    const active = document.activeElement;
    const focus = active instanceof HTMLElement &&
      active.closest('[data-roster-row]')
      ? active : null;

    const selection: [number, number] | null =
      focus instanceof HTMLInputElement &&
      focus.selectionStart !== null &&
      focus.selectionEnd !== null
        ? [focus.selectionStart, focus.selectionEnd]
        : null;

    const targetRow = target?.closest<HTMLElement>('[data-roster-row]');
    const focusRow = focus?.closest<HTMLElement>('[data-roster-row]');
    const blankClick = target &&
      !target.closest('button,input,select,textarea,a,[tabindex]');

    restore.current = {
      focus,
      selection,
      row: focusRow ?? targetRow ??
        (blankClick ? entries[entries.length - 1][1] : null),
    };

    setLocked(previous => {
      const next = new Map(previous);
      for (const [id] of entries) next.delete(id);
      return next;
    });
  }

  function scheduleRelease(delay = 0) {
    cancelTimer();
    timer.current = window.setTimeout(flushPending, delay);
  }

  // Finish pointer activation before moving its target in the DOM.
  useLayoutEffect(() => {
    setLocked(new Map());
    pending.current.clear();
    restore.current = null;
    pointer.current = null;
    pointerTarget.current = null;

    if (!open) return;

    function pointerDown(event: PointerEvent) {
      if (!event.isPrimary) return;
      cancelTimer();
      pointer.current = event.pointerId;
      pointerTarget.current = event.target instanceof Element
        ? event.target : null;
    }

    function pointerUp(event: PointerEvent) {
      if (pointer.current !== event.pointerId) return;
      // Fallback for a pointer release without a click.
      scheduleRelease(500);
    }

    function pointerCancel(event: PointerEvent) {
      if (pointer.current !== event.pointerId) return;
      pointerTarget.current = null;
      scheduleRelease();
    }

    function click(event: MouseEvent) {
      pointerTarget.current = event.target instanceof Element
        ? event.target : null;
      scheduleRelease();
    }

    function windowBlur() {
      pointerTarget.current = null;
      scheduleRelease();
    }

    window.addEventListener('pointerdown', pointerDown, true);
    window.addEventListener('pointerup', pointerUp, true);
    window.addEventListener('pointercancel', pointerCancel, true);
    window.addEventListener('click', click, true);
    window.addEventListener('blur', windowBlur);

    return () => {
      cancelTimer();
      pending.current.clear();
      restore.current = null;
      window.removeEventListener('pointerdown', pointerDown, true);
      window.removeEventListener('pointerup', pointerUp, true);
      window.removeEventListener('pointercancel', pointerCancel, true);
      window.removeEventListener('click', click, true);
      window.removeEventListener('blur', windowBlur);
    };
  }, [open, teamId]);

  // A keyed row may lose DOM focus when React moves it.
  useLayoutEffect(() => {
    const saved = restore.current;
    restore.current = null;
    if (!open || !saved) return;

    const { focus, row, selection } = saved;

    if (focus?.isConnected && document.activeElement !== focus &&
        (document.activeElement === document.body ||
         document.activeElement === document.documentElement)) {
      focus.focus({ preventScroll: true });

      if (focus instanceof HTMLInputElement && selection) {
        focus.setSelectionRange(selection[0], selection[1]);
      }
    }

    if (row?.isConnected) {
      row.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }, [locked, open]);

  // IDS-80: Move first, then focus the name field, before paint.
  function advanceToName(id: string, input: HTMLInputElement): boolean {
    const row = input.closest<HTMLElement>('[data-roster-row]');
    const name = row?.querySelector<HTMLInputElement>('[data-roster-name]');

    if (!row || !name || pointer.current !== null) return false;

    input.blur();
    cancelTimer();
    pointerTarget.current = null;
    pending.current.set(id, row);

    flushSync(() => flushPending());

    if (name.isConnected) {
      name.focus({ preventScroll: true });
      row.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }

    return true;
  }

  function beginNumberEdit(id: string, number: string) {
    pending.current.delete(id);

    setLocked(previous => {
      if (previous.has(id)) return previous;
      const next = new Map(previous);
      next.set(id, number);
      return next;
    });
  }

  function endNumberEdit(id: string, input: HTMLInputElement) {
    pending.current.set(id, input.closest<HTMLElement>('[data-roster-row]'));

    // Let keyboard focus settle; pointer clicks must complete first.
    if (pointer.current === null) scheduleRelease();
  }

  return {
    rows: sortRosterRows(players, locked),
    beginNumberEdit,
    endNumberEdit,
    advanceToName,
  };
}
