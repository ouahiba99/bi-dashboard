import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { BooksDatasetSchema } from "../src/domain/books.ts";
import { mapWebBooksRows } from "../src/services/webBooks.ts";

const datasetPath = fileURLToPath(
  new URL("../public/data/books.json", import.meta.url),
);
const sample = JSON.parse(await readFile(datasetPath, "utf8")) as unknown;

test("committed Books to Scrape sample dataset passes the production Zod schema", () => {
  const parsed = BooksDatasetSchema.parse(sample);
  assert.ok(parsed.rows.length > 0);
  assert.equal(parsed.source, "https://books.toscrape.com");
  for (const row of parsed.rows) {
    for (const value of Object.values(row)) {
      assert.ok(typeof value === "string" || typeof value === "number");
    }
  }
});

test("web data maps scraped book rows without inventing review or image fields", () => {
  const parsed = BooksDatasetSchema.parse(sample);
  const products = mapWebBooksRows(parsed.rows);

  assert.equal(products.length, parsed.rows.length);
  assert.equal(products[0].source, "webdata");
  assert.equal(products[0].name, parsed.rows[0].title);
  assert.equal(products[0].stock, parsed.rows[0].inStock === "yes" ? 1 : 0);
  assert.equal(products[0].reviews, null);
  assert.equal(products[0].image, undefined);
  assert.equal(products[0].sourceUrl, parsed.rows[0].productUrl ?? null);
  assert.equal(typeof products[0].id, "string");
});

test("the production web dataset schema rejects empty or invalid rows", () => {
  const parsed = BooksDatasetSchema.parse(sample);
  assert.equal(BooksDatasetSchema.safeParse({ ...parsed, rows: [] }).success, false);
  assert.equal(
    BooksDatasetSchema.safeParse({
      ...parsed,
      rows: [{ ...parsed.rows[0], rating: 6 }],
    }).success,
    false,
  );
});


test("legacy book rows receive stable content-based IDs instead of row-position IDs", () => {
  const legacyRow = {
    title: "Stable identity test", category: "Fiction", price: 10, rating: 4, inStock: "yes" as const,
  };
  const first = mapWebBooksRows([legacyRow])[0];
  const reordered = mapWebBooksRows([{ ...legacyRow, title: "Another book" }, legacyRow])[1];
  assert.equal(first.id, reordered.id);
  assert.equal(first.sourceUrl, null);
});
