export function courtRow(row: number, lineup = false) {
  const spacing = lineup ? 'gap-2' : 'gap-2.5';
  const divider = lineup ? 'mt-4 pt-4' : 'pt-2.5';
  return `grid grid-cols-3 ${spacing} ${row === 1 ? `${divider} border-t border-dashed border-line` : ''}`;
}
export const tileBase = 'min-w-0 rounded-lg flex flex-col items-center justify-center gap-0.5 px-1';
export const positionLabel = 'font-display text-caption font-semibold tracking-widest text-mute';

export function lineupTile(team: 'own' | 'opponent', active: boolean, libero: boolean, occupied: boolean) {
  const accent = team === 'own' ? 'border-primary' : 'border-secondary';
  const fill = team === 'own' ? 'bg-primary/10' : 'bg-secondary/10';
  let frame = occupied ? 'border border-line' : 'border border-dashed border-mute';
  if (active) frame = `border-2 ${accent}`;
  else if (libero) frame = `border-emphasis ${accent} ${fill}`;
  return `${tileBase} h-20 lg:h-24 ${frame}`;
}
