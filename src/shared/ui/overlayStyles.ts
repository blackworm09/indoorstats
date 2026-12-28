import { contentPadding } from './layoutStyles';

const backdrop = 'fixed inset-0 flex justify-center bg-black/80';
export const dialogBackdrop = `${backdrop} modal-insets z-100 items-center`;
export const confirmBackdropClass = `${backdrop} modal-insets z-200 items-center`;
export const responsiveBackdrop = `${backdrop} z-100 items-end sm:items-center`;
export const bottomBackdrop = `${backdrop} z-150 items-end`;
export const fullscreenOverlay = 'fixed inset-0 z-100 bg-background flex flex-col';

const panel = 'modal-panel w-full min-w-0 border border-line bg-surface text-ink';
const responsive = `${panel} rounded-t-2xl sm:rounded-2xl`;
export const rosterPanel = `${responsive} max-w-5xl flex flex-col overflow-hidden`;
export const teamPanel = `${responsive} sheet-insets max-w-xl overflow-y-auto shadow-2xl`;
export const errorPanel = `${responsive} sheet-insets max-w-md overflow-y-auto shadow-2xl`;
const bottomFrame = `${panel} max-w-4xl border-b-0 rounded-t-2xl`;
export const bottomPanel = `${bottomFrame} sheet-insets overflow-y-auto`;
export const bottomEditor = `${bottomFrame} flex flex-col overflow-hidden`;
export const compactDialog = `${panel} ${contentPadding} max-w-sm overflow-y-auto rounded-2xl wrap-anywhere`;
// Native dialogs live in the browser top layer and supply their own backdrop.
export const calendarPanel = `${compactDialog} calendar-panel m-auto backdrop:bg-black/80`;
