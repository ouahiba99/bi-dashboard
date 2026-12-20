/** RFC 4180-style cell escaping with spreadsheet formula-injection protection. */
export function csvCell(value: unknown): string {
  const text = String(value ?? "");
  const firstMeaningfulCharacter = text.trimStart()[0] ?? "";
  const safe = typeof value === "string" && ["=", "+", "-", "@"].includes(firstMeaningfulCharacter)
    ? "'" + text
    : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}
