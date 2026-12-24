// CSV files for a spreadsheet: every cell quoted when it needs it, and a text cell a spreadsheet would run as a formula opened with an apostrophe
// (CSV injection). A plain number, a minus amount too, stays a number.
const NUMBER = /^-?\d+(\.\d+)?$/;
export function csvCell(v: unknown): string {
  const raw = v === null || v === undefined ? '' : String(v);
  const safe = /^[\s]*[=+\-@]|^[\t\r\n]/.test(raw) && !NUMBER.test(raw) ? `'${raw}` : raw;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}
/** The file. It opens with a byte order mark so accents read right in Excel. */
export const csvFile = (rows: unknown[][]): string => `\uFEFF${rows.map((r) => r.map(csvCell).join(',')).join('\r\n')}\r\n`;
