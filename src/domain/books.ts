import { z } from "zod";

export const BOOKS_SOURCE = "https://books.toscrape.com" as const;

export const BookRowSchema = z.object({
  title: z.string().trim().min(1),
  category: z.string().trim().min(1),
  price: z.number().finite().nonnegative(),
  rating: z.number().int().min(1).max(5),
  inStock: z.enum(["yes", "no"]),
  // Optional for compatibility with the committed pre-URL snapshot.
  productUrl: z.string().url().refine((value) => {
    try { return new URL(value).origin === new URL(BOOKS_SOURCE).origin; }
    catch { return false; }
  }).optional(),
}).strict();

export const BooksDatasetSchema = z.object({
  source: z.literal(BOOKS_SOURCE),
  scrapedAt: z.string().refine((value) => {
    const timestamp = Date.parse(value);
    return Number.isFinite(timestamp) && new Date(timestamp).toISOString() === value;
  }, { message: "scrapedAt must be a canonical ISO 8601 UTC timestamp" }),
  rows: z.array(BookRowSchema).min(1, "Scraped dataset must contain at least one valid book"),
}).strict();

export type BookRow = z.infer<typeof BookRowSchema>;
export type BooksDataset = z.infer<typeof BooksDatasetSchema>;
