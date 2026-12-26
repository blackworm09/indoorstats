// IDS-124 (SEC): cell-based CSV serialization for the match export.
// Why: free text (player names, opponent, event texts) used to be interpolated
// directly, so commas, quotes and line breaks could shift cells, and text
// starting with = + - @ could be run as a formula by spreadsheet programs.
// Refs: IDS-124 option A (comments 10986, 11258); OWASP "CSV Injection".

/** Visible prefix that turns risky free text into plain text in spreadsheets. */
export const CSV_TEXT_PREFIX = 'Text: ';

// Characters that make a spreadsheet treat a cell as a formula (ASCII and full-width).
const FORMULA_START = /^[=+\-@＝＋－＠]/u;
// Invisible or blank characters a formula start can hide behind.
const LEADING_BLANK = /[\s\u200B-\u200D\u2060]/u;

function withoutLeadingBlanks(value: string): string {
  let index = 0;
  while (index < value.length) {
    const code = value.charCodeAt(index);
    if (code > 0x1f && code !== 0x7f && !LEADING_BLANK.test(value[index])) break;
    index++;
  }
  return value.slice(index);
}

function quote(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

/**
 * Untrusted free text from user input, imports or match context.
 * Always quoted; gets the visible prefix when it could start a formula.
 */
export function csvText(value: string): string {
  const risky = /^[\t\r\n]/.test(value) || FORMULA_START.test(withoutLeadingBlanks(value));
  return quote(risky ? CSV_TEXT_PREFIX + value : value);
}

/**
 * Trusted value produced by the app itself (counts, percentages, codes, fixed labels).
 * Left as is, quoted only when it contains a delimiter, quote or line break.
 * Never use this for text a person typed.
 */
export function csvValue(value: string | number): string {
  const text = String(value);
  return /[",\r\n]/.test(text) ? quote(text) : text;
}

/** One CSV line from already serialized cells. */
export function csvRow(...cells: string[]): string {
  return `${cells.join(',')}\n`;
}
