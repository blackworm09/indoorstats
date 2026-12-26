import { useEffect, useState } from 'react';

export function InfoDot({ text, light }: { text: string; light?: boolean }) {
  const [open, setOpen] = useState(false);
  // Closes on its own after 4.5 s, or on the next tap anywhere
  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => setOpen(false), 4500);
    const close = () => setOpen(false);
    const id = window.setTimeout(() => document.addEventListener('pointerdown', close), 0);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(id);
      document.removeEventListener('pointerdown', close);
    };
  }, [open]);
  return (
    <span className="relative inline-flex leading-none">
      {/* Small circle with a ~24px tap area, kept in the corner so it is not hit by accident */}
      <button
        type="button"
        aria-label="Info"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((o) => !o);
        }}
        onPointerDown={(e) => e.stopPropagation()}
        className="p-[5px] -m-[5px] cursor-pointer inline-flex"
      >
        <span
          className={`w-[14px] h-[14px] rounded-full border flex items-center justify-center text-[10px] leading-none italic font-bold font-serif ${light ? 'border-white/45 text-white/75' : 'border-black/30 text-black/55'}`}
        >
          i
        </span>
      </button>
      {open && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setOpen(false);
          }}
          className="absolute right-0 bottom-[calc(100%+8px)] z-20 w-52 rounded-lg bg-ink text-background px-3 py-2 text-detail font-bold leading-snug shadow-2xl normal-case tracking-normal text-left font-sans"
        >
          {text}
        </button>
      )}
    </span>
  );
}
