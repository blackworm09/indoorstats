import { headerFrame } from '../../shared/ui/layoutStyles';
import { FullscreenButton } from '../../shared/ui/FullscreenButton';

export function TopBar({ left, right }: { left?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <header className={headerFrame}>
      {left}
      <span className="min-w-0 flex-1 font-display text-xl font-bold tracking-label-wide">
        INDOOR<span className="text-primary">STATS</span>
      </span>
      <div className="flex shrink-0 items-center gap-2">
        <FullscreenButton />
        {right}
      </div>
    </header>
  );
}
