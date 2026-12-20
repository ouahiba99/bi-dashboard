/** RFC 4180-style cell escaping with spreadsheet formula-injection protection. */
export function csvCell(value: unknown): string {
  const text = String(value ?? "");
  const safe = typeof value === "string" && /^[\\u0000-\\u0020\\uFEFF]*[=+\\-@]/.test(text)
    ? "'" + text
    : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}
