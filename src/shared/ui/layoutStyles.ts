const column = 'flex flex-col min-h-0 min-w-0';
export const appShell = `${column} h-dvh bg-background text-ink font-sans`;
export const screen = `${column} h-full bg-background text-ink`;
export const headerFrame =
  'app-header flex shrink-0 flex-wrap items-center justify-between min-h-14 gap-2 border-b border-line bg-surface';
export const headerTitle = 'min-w-0 wrap-anywhere font-display text-xl font-bold';
export const scrollContent = 'min-h-0 min-w-0 flex-1 overflow-y-auto';
export const contentPadding = 'p-page';

export const liveLayout = `${column} flex-1 lg:grid lg:grid-cols-[minmax(0,47fr)_minmax(0,53fr)]`;
export const lineupLayout = `${scrollContent} flex flex-col lg:flex-row lg:overflow-hidden`;
const panel = `${contentPadding} flex min-w-0 flex-col gap-4 lg:overflow-y-auto`;
export function lineupCourt(withStats = false) {
  const size = withStats ? 'lg:order-2 lg:w-[38%] lg:border-l' : 'lg:w-[46%] lg:border-r';
  return `${panel} shrink-0 border-b lg:border-b-0 border-line ${size}`;
}
export const lineupTools = `${panel} flex-none lg:flex-1`;
export const rotationLayout = `${contentPadding} mx-auto grid max-w-6xl items-start gap-4 lg:grid-cols-5`;
export const preparationCourt = 'border-b border-line @4xl/lineup:w-[38%] @4xl/lineup:border-b-0 @4xl/lineup:border-l';
