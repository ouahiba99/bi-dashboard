import assert from "node:assert/strict";
import test from "node:test";
import { BOOKS_SOURCE } from "../src/domain/books.ts";
import {
  BookHistoryIndexSchema,
  BookHistorySnapshotSchema,
  createBookHistoryIndex,
  retainBookHistorySnapshots,
  summarizeBooksDataset,
} from "../src/domain/bookHistory.ts";

const dataset = {
  source: BOOKS_SOURCE,
  scrapedAt: "2026-12-17T03:23:00.000Z",
  rows: [
    { title: "A", category: "Fiction", price: 10, rating: 4, inStock: "yes" },
    { title: "B", category: "Fiction", price: 20, rating: 3, inStock: "no" },
    { title: "C", category: "History", price: 100, rating: 5, inStock: "yes" },
  ],
} as const;

test("book history aggregation reports median price and real availability", () => {
  const snapshot = summarizeBooksDataset(dataset);

  assert.equal(snapshot.date, "2026-12-17");
  assert.equal(snapshot.bookCount, 3);
  assert.equal(snapshot.averagePriceGbp, 43.33);
  assert.equal(snapshot.medianPriceGbp, 20);
  assert.equal(snapshot.inStockCount, 2);
  assert.equal(snapshot.outOfStockCount, 1);
  assert.equal(snapshot.availabilityRate, 66.67);
  assert.deepEqual(snapshot.categories.map((category) => category.category), ["Fiction", "History"]);
  assert.equal(snapshot.categories[0].medianPriceGbp, 15);
  assert.equal(snapshot.categories[0].availabilityRate, 50);
});

test("history upserts one snapshot per UTC day and preserves ascending order", () => {
  const older = summarizeBooksDataset({
    ...dataset,
    scrapedAt: "2026-12-15T03:23:00.000Z",
  });
  const current = summarizeBooksDataset(dataset);
  const updatedCurrent = summarizeBooksDataset({
    ...dataset,
    scrapedAt: "2026-12-17T04:00:00.000Z",
    rows: [{ ...dataset.rows[0], price: 12 }],
  });

  const index = createBookHistoryIndex([current, older], updatedCurrent, "2026-12-17T04:01:00.000Z");
  assert.deepEqual(index.snapshots.map((snapshot) => snapshot.date), ["2026-12-15", "2026-12-17"]);
  assert.equal(index.snapshots[1].bookCount, 1);
  assert.equal(index.snapshots[1].medianPriceGbp, 12);
  assert.equal(BookHistoryIndexSchema.safeParse(index).success, true);
});

test("history retention keeps the latest 90 calendar days only", () => {
  const snapshots = [
    summarizeBooksDataset({ ...dataset, scrapedAt: "2026-09-18T00:00:00.000Z" }),
    summarizeBooksDataset({ ...dataset, scrapedAt: "2026-09-19T00:00:00.000Z" }),
    summarizeBooksDataset({ ...dataset, scrapedAt: "2026-12-17T00:00:00.000Z" }),
    summarizeBooksDataset({ ...dataset, scrapedAt: "2026-12-18T00:00:00.000Z" }),
  ];

  const retained = retainBookHistorySnapshots(snapshots, "2026-12-17");
  assert.deepEqual(retained.map((snapshot) => snapshot.date), ["2026-09-19", "2026-12-17"]);
});

test("history validation rejects inconsistent inventory totals and duplicate dates", () => {
  const snapshot = summarizeBooksDataset(dataset);
  assert.equal(
    BookHistorySnapshotSchema.safeParse({ ...snapshot, outOfStockCount: 0 }).success,
    false,
  );

  const duplicateIndex = {
    version: 1,
    generatedAt: "2026-12-17T00:00:00.000Z",
    retentionDays: 90,
    snapshots: [snapshot, snapshot],
  };
  assert.equal(BookHistoryIndexSchema.safeParse(duplicateIndex).success, false);
});

test("an empty history index is valid before the first scheduled archive", () => {
  assert.equal(
    BookHistoryIndexSchema.safeParse({
      version: 1,
      generatedAt: "2026-12-17T00:00:00.000Z",
      retentionDays: 90,
      snapshots: [],
    }).success,
    true,
  );
});
