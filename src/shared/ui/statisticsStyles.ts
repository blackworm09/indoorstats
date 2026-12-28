import { contentPadding } from './layoutStyles';

export const analysisPage = `${contentPadding} flex min-w-0 flex-col gap-4`;
export const section = 'min-w-0 flex flex-col gap-4';
export const reportCard = `${section} rounded-xl border border-line bg-surface p-3 lg:p-4`;
const heading = 'font-display font-bold tracking-display-wide uppercase wrap-anywhere';
export const sectionTitle = `${heading} text-base`;
export const compactTitle = `${heading} text-sm`;
const numberStyle = 'font-display font-bold tabular-nums';
export const metric = `${numberStyle} text-xl`;
export const compactMetric = `${numberStyle} text-base`;
export const tableRow = 'border-t border-line';
export const tableScroll = 'min-w-0 max-w-full overflow-x-auto';
