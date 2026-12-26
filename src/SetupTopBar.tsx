import { FullscreenButton } from './FullscreenButton';

export function TopBar({ right }: { right?: React.ReactNode }) {
  return (
    <div className="h-16 shrink-0 flex items-center justify-between px-5 lg:px-7 border-b border-line bg-surface">
      <span className="font-display text-xl font-bold tracking-label-wide">
        INDOOR<span className="text-primary">STATS</span>
      </span>
      <div className="flex shrink-0 items-center gap-2">
        <FullscreenButton />
        {right}
      </div>
    </div>
  );
}
