export function formatPercent(value: number | null): string {
  if (value === null) return '–';

  const rounded = Math.round(value * 100);

  return `${rounded < 0 ? '−' : ''}${Math.abs(rounded)}%`;
}
