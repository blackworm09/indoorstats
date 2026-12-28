export const inputBase = 'min-w-0 bg-card border rounded-control h-control';
const frame = `${inputBase} border-line outline-none aria-invalid:border-bad`;
const field = `${frame} px-3`;
export const inputClass = `${field} focus-visible:border-primary`;
export const opponentInputClass = `${field} focus-visible:border-secondary`;
export const neutralInput = `${field} focus-visible:border-ink`;
export function jerseyInput(opponent: boolean) {
  return `${frame} px-1 ${opponent ? 'focus-visible:border-secondary' : 'focus-visible:border-primary'}`;
}
