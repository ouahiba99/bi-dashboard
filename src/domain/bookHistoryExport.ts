export type BookHistoryCsvRow = {
  date: string;
  category: string;
  bookCount: number;
  medianPriceGbp: number;
  availabilityRate: number;
};

const CSV_COLUMNS = [
  "date_utc",
  "category",
  "book_count",
  "median_price_gbp",
  "availability_rate_percent",
] as const;

function csvCell(value: string | number): string {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function serializeBookHistoryCsv(rows: BookHistoryCsvRow[]): string {
  const header = CSV_COLUMNS.join(",");
  if (rows.length === 0) return header;

  return [
    header,
    ...rows.map((row) => [
      row.date,
      row.category,
      row.bookCount,
      row.medianPriceGbp,
      row.availabilityRate,
    ].map(csvCell).join(",")),
  ].join("\r\n");
}
