import assert from "node:assert/strict";
import test from "node:test";
import { serializeBookHistoryCsv } from "../src/domain/bookHistoryExport.ts";

test("history CSV contains stable headers and one row per observation", () => {
  const csv = serializeBookHistoryCsv([
    {
      date: "2026-12-17",
      category: "Fiction",
      bookCount: 120,
      medianPriceGbp: 24.5,
      availabilityRate: 87.25,
    },
    {
      date: "2026-12-18",
      category: "History",
      bookCount: 80,
      medianPriceGbp: 19.99,
      availabilityRate: 91,
    },
  ]);

  assert.equal(
    csv,
    [
      "date_utc,category,book_count,median_price_gbp,availability_rate_percent",
      "2026-12-17,Fiction,120,24.5,87.25",
      "2026-12-18,History,80,19.99,91",
    ].join("\r\n"),
  );
});

test("history CSV correctly escapes commas, quotes, and line breaks", () => {
  const csv = serializeBookHistoryCsv([
    {
      date: "2026-12-17",
      category: 'Children, "Young Readers"\n',
      bookCount: 10,
      medianPriceGbp: 12,
      availabilityRate: 50,
    },
  ]);

  assert.ok(csv.includes('"Children, ""Young Readers""\n"'));
});

test("history CSV emits the header when there are no observations", () => {
  assert.equal(
    serializeBookHistoryCsv([]),
    "date_utc,category,book_count,median_price_gbp,availability_rate_percent",
  );
});
