export const buttonBase = 'rounded-control font-display font-bold uppercase wrap-anywhere disabled:opacity-40';
export const labeledButton = `${buttonBase} min-h-control text-sm border px-3 tracking-label`;
export const tightButton = `${buttonBase} min-h-control text-sm border border-line`;
export const buttonClass = `${tightButton} px-4`;
export const primaryClass = `${buttonClass} bg-ink text-background`;
export const iconButton =
  'inline-flex size-control shrink-0 items-center justify-center rounded-control border border-line disabled:opacity-40 [&>svg]:size-5';
export const standardChoice = `${buttonBase} min-h-control text-sm border px-2.5`;
export const standardButton = `${standardChoice} border-line`;
// Compact controls are for dense content such as filters, never header or workflow actions.
export const compactChoice = `${buttonBase} min-h-control-compact border px-2.5`;
export const compactButton = `${compactChoice} border-line`;
export const largeBase = `${buttonBase} min-h-control-large px-3`;
export const largeButton = `${largeBase} border border-line`;
export const largePrimary = `${largeButton} bg-ink text-background`;
export function selectedTeam(team: 'own' | 'opponent', active: boolean) {
  if (!active) return 'border-line';
  return team === 'own' ? 'border-primary text-primary' : 'border-secondary text-secondary';
}
export const neutralChoice = (active: boolean) => (active ? 'border-ink text-ink' : 'border-line text-mute');
export const segmentButton =
  'min-h-control-compact px-2 font-display font-bold uppercase disabled:opacity-40 wrap-anywhere';
