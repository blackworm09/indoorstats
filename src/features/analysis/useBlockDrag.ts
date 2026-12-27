import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';

const EDGE = 72;
const STEP: Record<string, number> = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 };

/** Pixels to scroll per frame while the pointer is held near the top or bottom edge. */
export function edgeScroll(y: number, top: number, bottom: number): number {
  if (y < top + EDGE) return -Math.min(14, (top + EDGE - y) / 5);
  if (y > bottom - EDGE) return Math.min(14, (y - bottom + EDGE) / 5);
  return 0;
}

const blockAt = (x: number, y: number) =>
  document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-block]')?.dataset.block ?? null;

/** Pointer events instead of native drag and drop, so it also works with touch. The order changes on release. */
export function useBlockDrag<Id extends string>(ids: readonly Id[], onMove: (id: Id, target: Id) => void) {
  const [drag, setDrag] = useState<{ id: Id; over: Id | null } | null>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const handle = useRef<HTMLElement | null>(null);
  const active = drag !== null;

  useEffect(() => {
    const scroller = handle.current?.closest('.overflow-y-auto');
    if (!active || !scroller) return;
    let frame = 0;
    const tick = () => {
      const { top, bottom } = scroller.getBoundingClientRect();
      const { x, y } = pointer.current;
      scroller.scrollTop += edgeScroll(y, top, bottom);
      const over = ids.find((id) => id === blockAt(x, y)) ?? null;
      setDrag((current) => (current && current.over !== over ? { ...current, over } : current));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    const cancel = (event: globalThis.KeyboardEvent) => event.key === 'Escape' && setDrag(null);
    window.addEventListener('keydown', cancel);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown', cancel);
    };
  }, [active, ids]);

  const track = (event: PointerEvent<HTMLElement>) => {
    pointer.current = { x: event.clientX, y: event.clientY };
  };
  const handleProps = (id: Id) => ({
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (event.button !== 0 || !event.isPrimary) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      handle.current = event.currentTarget;
      track(event);
      setDrag({ id, over: id });
    },
    onPointerMove: track,
    onPointerUp: (event: PointerEvent<HTMLElement>) => {
      const target = ids.find((item) => item === blockAt(event.clientX, event.clientY));
      if (drag && target && target !== drag.id) onMove(drag.id, target);
      setDrag(null);
    },
    onPointerCancel: () => setDrag(null),
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      const target = ids[ids.indexOf(id) + (STEP[event.key] ?? 0)];
      if (!STEP[event.key]) return;
      event.preventDefault();
      if (target) onMove(id, target);
    },
  });
  return { drag, handleProps };
}
