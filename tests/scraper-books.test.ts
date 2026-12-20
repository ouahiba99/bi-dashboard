import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { booksToScrapeAdapter } from "../scraper/adapters/booksToScrape.ts";

const fixturePath = fileURLToPath(
  new URL("../scraper/tests/fixtures/books-category.html", import.meta.url),
);
const fixture = await readFile(fixturePath, "utf8");

test("Books to Scrape category parser extracts same-origin category URLs from saved HTML", () => {
  const categories = booksToScrapeAdapter.parseCategories(
    fixture,
    "https://books.toscrape.com/",
  );

  assert.deepEqual(categories, [
    {
      name: "Fiction",
      url: "https://books.toscrape.com/catalogue/category/books/fiction_10/index.html",
    },
    {
      name: "Nonfiction",
      url: "https://books.toscrape.com/catalogue/category/books/nonfiction_13/index.html",
    },
  ]);
});

test("Books to Scrape parser extracts flat rows and pagination from saved HTML", () => {
  const result = booksToScrapeAdapter.parseCategoryPage(
    fixture,
    "Philosophy",
    "https://books.toscrape.com/catalogue/category/books/philosophy_%E5%93%B2%E5%AD%A6/index.html",
  );

  assert.deepEqual(result.rows, [
    {
      title: "The Republic",
      category: "Philosophy",
      price: 33.78,
      rating: 4,
      inStock: "yes",
      productUrl: "https://books.toscrape.com/catalogue/the-republic_3/index.html",
    },
    {
      title: "The Prince",
      category: "Philosophy",
      price: 56.78,
      rating: 2,
      inStock: "no",
      productUrl: "https://books.toscrape.com/catalogue/the-prince_8/index.html",
    },
  ]);
  assert.equal(
    result.nextUrl,
    "https://books.toscrape.com/catalogue/category/books/philosophy_%E5%93%B2%E5%AD%A6/page-2.html",
  );
  for (const row of result.rows) {
    for (const value of Object.values(row)) {
      assert.ok(typeof value === "string" || typeof value === "number");
    }
  }
});

test("Books to Scrape parser rejects pages without product cards", () => {
  assert.throws(
    () => booksToScrapeAdapter.parseCategoryPage("<html><body>maintenance</body></html>", "Fiction", "https://books.toscrape.com/"),
    /No book cards found/,
  );
});

test("Books to Scrape parser rejects unknown availability text", () => {
  const malformed = fixture.replace("In stock", "Availability unknown");
  assert.throws(
    () => booksToScrapeAdapter.parseCategoryPage(malformed, "Philosophy", "https://books.toscrape.com/"),
    /Missing or invalid availability status/,
  );
});

test("Books to Scrape parser fails on malformed product rows instead of publishing partial data", () => {
  const malformed = fixture.replace('star-rating Four', 'star-rating Unknown');
  assert.throws(
    () => booksToScrapeAdapter.parseCategoryPage(malformed, "Philosophy", "https://books.toscrape.com/"),
    /Missing or invalid star rating class/,
  );
});
