import { useRef, type MouseEvent, type PointerEvent } from 'react';

export function useCourtPress(onTap: () => void, onLong: () => void) {
  const timer = useRef<number | undefined>(undefined);
  const longFired = useRef(false);
  const origin = useRef<{ x: number; y: number } | null>(null);
  const fireLong = () => {
    if (longFired.current) return;
    longFired.current = true;
    window.clearTimeout(timer.current);
    onLong();
  };
  // Touch browsers cancel the pointer during a hold (pointercancel/pointerleave), so only movement or lifting the finger stops it
  const start = (e: PointerEvent) => {
    longFired.current = false;
    origin.current = { x: e.clientX, y: e.clientY };
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(fireLong, 450);
  };
  const move = (e: PointerEvent) => {
    const o = origin.current;
    if (o && Math.hypot(e.clientX - o.x, e.clientY - o.y) > 12) {
      window.clearTimeout(timer.current);
      origin.current = null;
    }
  };
  const end = () => {
    window.clearTimeout(timer.current);
    origin.current = null;
  };

  const onClick = () => {
    if (!longFired.current) onTap();
    longFired.current = false;
  };
  const onContextMenu = (event: MouseEvent) => {
    event.preventDefault();
    fireLong();
  };
  // Own tiles require a prior pointer press. Opponent tiles also support a standalone context menu.
  const onPressedContextMenu = (event: MouseEvent) => {
    event.preventDefault();
    if (origin.current || timer.current) fireLong();
  };
  return {
    handlers: { onPointerDown: start, onPointerMove: move, onPointerUp: end, onClick },
    onContextMenu,
    onPressedContextMenu,
  };
}
