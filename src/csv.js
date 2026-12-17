// RFC 4180 CSV formatting shared by the modules that export CSV.

/**
 * Formats one CSV field per RFC 4180: values containing a comma, a double
 * quote, CR or LF are quoted with inner quotes doubled; others are unchanged.
 * `undefined` becomes an empty field.
 * @param {string | number | undefined} value
 * @returns {string}
 */
export function csvField(value) {
  const text = value === undefined ? '' : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/**
 * Formats a header and rows as CSV: one line per row, fields formatted by
 * csvField(), lines joined with CRLF and no trailing line break.
 * @param {string[]} header the column names
 * @param {Array<Array<string | number | undefined>>} rows one array of values per row
 * @returns {string}
 */
export function formatCsv(header, rows) {
  return [header, ...rows].map((row) => row.map(csvField).join(',')).join('\r\n');
}
