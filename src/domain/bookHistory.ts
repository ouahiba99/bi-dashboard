import { z } from "zod";
import { BookRowSchema, type BooksDataset } from "./books.ts";

export const BOOK_HISTORY_RETENTION_DAYS = 90 as const;

function isDateOnly(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isCanonicalIsoTimestamp(value: string): boolean {
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString() === value;
}

export const BookCategoryHistorySchema = z.object({
  category: z.string().trim().min(1),
  bookCount: z.number().int().positive(),
  medianPriceGbp: z.number().finite().nonnegative(),
  availabilityRate: z.number().finite().min(0).max(100),
}).strict();

export const BookHistorySnapshotSchema = z.object({
  date: z.string().refine(isDateOnly, "date must be a real YYYY-MM-DD UTC calendar date"),
  scrapedAt: z.string().refine(isCanonicalIsoTimestamp, "scrapedAt must be a canonical ISO 8601 UTC timestamp"),
  bookCount: z.number().int().positive(),
  averagePriceGbp: z.number().finite().nonnegative(),
  medianPriceGbp: z.number().finite().nonnegative(),
  inStockCount: z.number().int().nonnegative(),
  outOfStockCount: z.number().int().nonnegative(),
  availabilityRate: z.number().finite().min(0).max(100),
  categories: z.array(BookCategoryHistorySchema).min(1),
}).strict().superRefine((snapshot, context) => {
  if (snapshot.inStockCount + snapshot.outOfStockCount !== snapshot.bookCount) {
    context.addIssue({
      code: "custom",
      path: ["bookCount"],
      message: "inStockCount and outOfStockCount must add up to bookCount",
    });
  }

  const categoryCount = snapshot.categories.reduce((total, category) => total + category.bookCount, 0);
  if (categoryCount !== snapshot.bookCount) {
    context.addIssue({
      code: "custom",
      path: ["categories"],
      message: "category book counts must add up to bookCount",
    });
  }
});

export const BookHistoryIndexSchema = z.object({
  version: z.literal(1),
  generatedAt: z.string().refine(isCanonicalIsoTimestamp, "generatedAt must be a canonical ISO 8601 UTC timestamp"),
  retentionDays: z.literal(BOOK_HISTORY_RETENTION_DAYS),
  snapshots: z.array(BookHistorySnapshotSchema).max(BOOK_HISTORY_RETENTION_DAYS),
}).strict().superRefine((index, context) => {
  const dates = index.snapshots.map((snapshot) => snapshot.date);
  if (new Set(dates).size !== dates.length) {
    context.addIssue({ code: "custom", path: ["snapshots"], message: "snapshot dates must be unique" });
  }
  for (let position = 1; position < dates.length; position += 1) {
    if (dates[position] <= dates[position - 1]) {
      context.addIssue({ code: "custom", path: ["snapshots", position, "date"], message: "snapshots must be sorted by date ascending" });
    }
  }
});

export type BookCategoryHistory = z.infer<typeof BookCategoryHistorySchema>;
export type BookHistorySnapshot = z.infer<typeof BookHistorySnapshotSchema>;
export type BookHistoryIndex = z.infer<typeof BookHistoryIndexSchema>;

function roundMetric(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function median(values: number[]): number {
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return roundMetric(sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle]);
}

export function summarizeBooksDataset(dataset: BooksDataset): BookHistorySnapshot {
  const rows = dataset.rows.map((row) => BookRowSchema.parse(row));
  const prices = rows.map((row) => row.price);
  const inStockCount = rows.filter((row) => row.inStock === "yes").length;
  const categories = new Map<string, typeof rows>();

  for (const row of rows) {
    const group = categories.get(row.category) ?? [];
    group.push(row);
    categories.set(row.category, group);
  }

  return BookHistorySnapshotSchema.parse({
    date: dataset.scrapedAt.slice(0, 10),
    scrapedAt: dataset.scrapedAt,
    bookCount: rows.length,
    averagePriceGbp: roundMetric(prices.reduce((total, price) => total + price, 0) / prices.length),
    medianPriceGbp: median(prices),
    inStockCount,
    outOfStockCount: rows.length - inStockCount,
    availabilityRate: roundMetric((inStockCount / rows.length) * 100),
    categories: [...categories.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([category, books]) => {
        const available = books.filter((book) => book.inStock === "yes").length;
        return {
          category,
          bookCount: books.length,
          medianPriceGbp: median(books.map((book) => book.price)),
          availabilityRate: roundMetric((available / books.length) * 100),
        };
      }),
  });
}

export function retainBookHistorySnapshots(
  snapshots: BookHistorySnapshot[],
  asOfDate: string,
): BookHistorySnapshot[] {
  if (!isDateOnly(asOfDate)) throw new Error("asOfDate must be a real YYYY-MM-DD date");
  const cutoff = new Date(`${asOfDate}T00:00:00.000Z`);
  cutoff.setUTCDate(cutoff.getUTCDate() - (BOOK_HISTORY_RETENTION_DAYS - 1));
  const cutoffDate = cutoff.toISOString().slice(0, 10);

  return snapshots
    .filter((snapshot) => snapshot.date >= cutoffDate && snapshot.date <= asOfDate)
    .sort((left, right) => left.date.localeCompare(right.date));
}

export function createBookHistoryIndex(
  previous: BookHistorySnapshot[],
  current: BookHistorySnapshot,
  generatedAt = new Date().toISOString(),
): BookHistoryIndex {
  const byDate = new Map(previous.map((snapshot) => [snapshot.date, snapshot]));
  // A manual rerun replaces that day's aggregate instead of creating duplicates.
  byDate.set(current.date, current);

  const snapshots = retainBookHistorySnapshots(
    [...byDate.values()],
    current.date,
  );

  return BookHistoryIndexSchema.parse({
    version: 1,
    generatedAt,
    retentionDays: BOOK_HISTORY_RETENTION_DAYS,
    snapshots,
  });
}
