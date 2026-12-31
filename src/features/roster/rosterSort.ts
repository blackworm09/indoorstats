import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { Player } from '../../contracts/lineup';

import { compareJerseys } from '../../domain/roster/roster';

// IDS-80: Sort the presentation, never the stored roster.
// Original order matters for lineup and libero defaults.
export function sortRosterRows(players: readonly Player[], lockedNumbers: ReadonlyMap<string, string> = new Map()) {
  return players
    .map((player, originalIndex) => ({
      player,
      originalIndex,
      number: lockedNumbers.get(player.id) ?? player.number,
    }))
    .sort((a, b) => compareJerseys(a.number, b.number) || a.originalIndex - b.originalIndex);
}

export function useRosterSort(players: readonly Player[], open: boolean, teamId: string) {
  const [locked, setLocked] = useState<Map<string, string>>(() => new Map());
  const [sortScope, setSortScope] = useState({ open, teamId });
  if (sortScope.open !== open || sortScope.teamId !== teamId) {
    setSortScope({ open, teamId });
    setLocked(new Map());
  }
  const pending = useRef(new Map<string, HTMLElement | null>());
  const pointer = useRef<number | null>(null);
  const pointerTarget = useRef<Element | null>(null);
  const timer = useRef<number | null>(null);
  const restore = useRef<{
    focus: HTMLElement | null;
    row: HTMLElement | null;
    selection: [number, number] | null;
  } | null>(null);

  const cancelTimer = useCallback(() => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);

  const flushPending = useCallback(() => {
    timer.current = null;
    pointer.current = null;

    const target = pointerTarget.current;
    pointerTarget.current = null;

    if (!pending.current.size) return;

    const entries = Array.from(pending.current.entries());
    pending.current.clear();

    const active = document.activeElement;
    const focus = active instanceof HTMLElement && active.closest('[data-roster-row]') ? active : null;

    const selection: [number, number] | null =
      focus instanceof HTMLInputElement && focus.selectionStart !== null && focus.selectionEnd !== null
        ? [focus.selectionStart, focus.selectionEnd]
        : null;

    const targetRow = target?.closest<HTMLElement>('[data-roster-row]');
    const focusRow = focus?.closest<HTMLElement>('[data-roster-row]');
    const blankClick = target && !target.closest('button,input,select,textarea,a,[tabindex]');

    restore.current = {
      focus,
      selection,
      row: focusRow ?? targetRow ?? (blankClick ? entries[entries.length - 1][1] : null),
    };

    setLocked((previous) => {
      const next = new Map(previous);
      for (const [id] of entries) next.delete(id);
      return next;
    });
  }, []);

  const scheduleRelease = useCallback(
    (delay = 0) => {
      cancelTimer();
      timer.current = window.setTimeout(flushPending, delay);
    },
    [cancelTimer, flushPending],
  );

  // Finish pointer activation before moving its target in the DOM.
  useLayoutEffect(() => {
    const pendingEdits = pending.current;
    pendingEdits.clear();
    restore.current = null;
    pointer.current = null;
    pointerTarget.current = null;

    if (!open) return;

    function pointerDown(event: PointerEvent) {
      if (!event.isPrimary) return;
      cancelTimer();
      pointer.current = event.pointerId;
      pointerTarget.current = event.target instanceof Element ? event.target : null;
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
      pointerTarget.current = event.target instanceof Element ? event.target : null;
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
      pendingEdits.clear();
      restore.current = null;
      window.removeEventListener('pointerdown', pointerDown, true);
      window.removeEventListener('pointerup', pointerUp, true);
      window.removeEventListener('pointercancel', pointerCancel, true);
      window.removeEventListener('click', click, true);
      window.removeEventListener('blur', windowBlur);
    };
  }, [open, teamId, cancelTimer, scheduleRelease]);

  // A keyed row may lose DOM focus when React moves it.
  useLayoutEffect(() => {
    const saved = restore.current;
    restore.current = null;
    if (!open || !saved) return;

    const { focus, row, selection } = saved;

    if (
      focus?.isConnected &&
      document.activeElement !== focus &&
      (document.activeElement === document.body || document.activeElement === document.documentElement)
    ) {
      focus.focus({ preventScroll: true });

      if (focus instanceof HTMLInputElement && selection) {
        focus.setSelectionRange(selection[0], selection[1]);
      }
    }

    if (row?.isConnected) {
      row.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }, [locked, open]);

  function beginNumberEdit(id: string, number: string) {
    pending.current.delete(id);

    setLocked((previous) => {
      if (previous.has(id)) return previous;
      const next = new Map(previous);
      next.set(id, number);
      return next;
    });
  }

  function endNumberEdit(id: string, input: HTMLInputElement) {
    if (!locked.has(id)) return;
    pending.current.set(id, input.closest<HTMLElement>('[data-roster-row]'));

    // Let keyboard focus settle; pointer clicks must complete first.
    if (pointer.current === null) scheduleRelease();
  }

  return {
    rows: sortRosterRows(players, locked),
    beginNumberEdit,
    endNumberEdit,
  };
}
