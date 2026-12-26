import { useRef, type HTMLAttributes } from 'react';

type Press = { id: number; x: number; y: number; armed: boolean };

type BackdropHandlers = Pick<
  HTMLAttributes<HTMLDivElement>,
  | 'onPointerDown'
  | 'onPointerMove'
  | 'onPointerUp'
  | 'onPointerCancel'
  | 'onPointerLeave'
  | 'onWheelCapture'
  | 'onScrollCapture'
  | 'onClick'
>;

// IDS-146 A3.2: only a complete tap/click on this backdrop can invoke the existing Cancel action.
export function useBackdropCancel(cancel?: () => void): BackdropHandlers {
  const press = useRef<Press | null>(null);
  const clear = () => {
    press.current = null;
  };

  return {
    onPointerDown: (event) => {
      clear();
      if (cancel && event.target === event.currentTarget && event.isPrimary && event.button === 0) {
        press.current = { id: event.pointerId, x: event.clientX, y: event.clientY, armed: false };
      }
    },
    onPointerMove: (event) => {
      const start = press.current;
      if (start?.id === event.pointerId && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 8) clear();
    },
    onPointerUp: (event) => {
      const start = press.current;
      if (!start || start.id !== event.pointerId) return;
      const { currentTarget, clientX, clientY } = event;
      // Touch may capture the pointer to the backdrop even if it is released over the panel.
      start.armed =
        event.target === currentTarget &&
        Math.hypot(clientX - start.x, clientY - start.y) <= 8 &&
        currentTarget.ownerDocument.elementFromPoint(clientX, clientY) === currentTarget;
    },
    onPointerCancel: clear,
    onPointerLeave: () => {
      if (!press.current?.armed) clear();
    },
    onWheelCapture: clear,
    onScrollCapture: clear,
    onClick: (event) => {
      const armed = press.current?.armed;
      clear();
      if (event.target !== event.currentTarget) return;
      event.stopPropagation();
      if (event.detail > 0 && armed) cancel?.();
    },
  };
}
