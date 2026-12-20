import { BooksDatasetSchema, type BookRow } from "../domain/books.ts";
import type { Product } from "./catalog";

export async function fetchWebBooksDataset(signal?: AbortSignal) {
  const baseUrl = import.meta.env.BASE_URL;
  const response = await fetch(`${baseUrl}data/books.json`, { signal });

  if (!response.ok) {
    throw new Error(`Web data request failed (HTTP ${response.status})`);
  }

  const payload: unknown = await response.json();
  const parsed = BooksDatasetSchema.safeParse(payload);

  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join(".") || "dataset"}: ${issue.message}`)
      .join("; ");
    throw new Error(`The books dataset is invalid: ${details}`);
  }

  return parsed.data;
}

export function mapWebBooksRows(rows: BookRow[]): Product[] {
  return rows.map((row) => ({
    // Legacy snapshots lack product URLs; use stable content identity instead of row position.
    id: row.productUrl ?? JSON.stringify([row.category.trim().toLowerCase(), row.title.trim().toLowerCase()]),
    name: row.title,
    brand: "Books to Scrape",
    category: row.category,
    tags: [row.category.toLowerCase()],
    price: row.price,
    rating: row.rating,
    stock: row.inStock === "yes" ? 1 : 0,
    reviews: null,
    discount: null,
    source: "webdata",
    sourceUrl: row.productUrl ?? null,
  }));
}
