import assert from "node:assert/strict";
import testCase from "node:test";
import { buildCatalogInsightBrief } from "../src/domain/insights.ts";

testCase("price insights compare only like-currency price observations", () => {
  const brief = buildCatalogInsightBrief([
    { id: 1, name: "A", category: "phones", measurements: [{ kind: "price", value: 100, currency: "USD" }] },
    { id: 2, name: "B", category: "phones", measurements: [{ kind: "price", value: 200, currency: "USD" }] },
    { id: 3, name: "C", category: "phones", measurements: [{ kind: "price", value: 300, currency: "BRL" }] },
  ], "dummy");
  assert.equal(brief.cards.find((card) => card.label === "Median price · USD")?.value, "$150.00");
  assert.match(brief.cards.find((card) => card.label === "Median price · BRL")?.value ?? "", /300/);
  assert.equal(brief.cards.find((card) => card.label === "Rating coverage")?.value, "0%");
});


testCase("providers without a rating capability do not show a false zero-coverage metric", () => {
  const brief = buildCatalogInsightBrief([
    { id: "listing-1", name: "Listing", category: "Phones", measurements: [{ kind: "price", value: 100, currency: "BRL" }], rating: null },
  ], "mercadolibre");
  assert.equal(brief.cards.some((card) => card.label === "Rating coverage"), false);
});

testCase("Open Library uses publication year rather than treating it as price", () => {
  const brief = buildCatalogInsightBrief([
    { id: 1, name: "A", category: "Fiction", measurements: [{ kind: "publication_year", value: 1990 }] },
    { id: 2, name: "B", category: "Fiction", measurements: [{ kind: "publication_year", value: 2010 }] },
  ], "openlibrary");
  assert.equal(brief.cards.find((card) => card.label === "Median publication year")?.value, "2000");
  assert.equal(brief.cards.some((card) => card.label === "Median listed price"), false);
});

testCase("Open Food Facts distinguishes grade coverage from the grade-A share", () => {
  const brief = buildCatalogInsightBrief([
    { id: 1, name: "A", category: "Food", nutritionGrade: "a", scanCount: 12 },
    { id: 2, name: "B", category: "Food", nutritionGrade: "c", scanCount: 8 },
    { id: 3, name: "C", category: "Food", nutritionGrade: null },
  ], "openfood");
  assert.equal(brief.cards.find((card) => card.label === "Nutri-Score A share")?.value, "50%");
  assert.equal(brief.cards.find((card) => card.label === "Grade coverage")?.value, "67%");
});

testCase("crypto concentration is based on market cap and keeps volume separate", () => {
  const brief = buildCatalogInsightBrief([
    { id: 1, name: "Asset A", category: "Layer 1", marketCap: 900, marketVolume: 40 },
    { id: 2, name: "Asset B", category: "Layer 1", marketCap: 100, marketVolume: 60 },
  ], "coingecko");
  assert.equal(brief.cards.find((card) => card.label === "Largest asset share")?.value, "90%");
  assert.match(brief.caveat, /different things/);
});

testCase("inventory insights separate zero stock, low stock and missing inventory", () => {
  const brief = buildCatalogInsightBrief([
    { id: 1, name: "Out", category: "Phones", measurements: [{ kind: "price", value: 100, currency: "USD" }], stock: 0 },
    { id: 2, name: "Low", category: "Phones", measurements: [{ kind: "price", value: 120, currency: "USD" }], stock: 3 },
    { id: 3, name: "Healthy", category: "Phones", measurements: [{ kind: "price", value: 130, currency: "USD" }], stock: 40 },
    { id: 4, name: "Unknown", category: "Phones", measurements: [{ kind: "price", value: 140, currency: "USD" }], stock: null },
  ], "dummy");
  assert.equal(brief.cards.find((card) => card.label === "Low-stock records")?.value, "33%");
  assert.equal(brief.cards.find((card) => card.label === "Out-of-stock records")?.value, "33%");
});

testCase("scraped book stock is treated as a binary availability flag, not unit inventory", () => {
  const brief = buildCatalogInsightBrief([
    { id: 1, name: "Available", category: "Fiction", measurements: [{ kind: "price", value: 10, currency: "GBP" }], stock: 1 },
    { id: 2, name: "Unavailable", category: "Fiction", measurements: [{ kind: "price", value: 12, currency: "GBP" }], stock: 0 },
    { id: 3, name: "Unknown", category: "Fiction", measurements: [{ kind: "price", value: 14, currency: "GBP" }], stock: null },
  ], "webdata");
  assert.equal(brief.cards.find((card) => card.label === "Book availability")?.value, "50%");
  assert.equal(brief.cards.some((card) => card.label === "Low-stock records"), false);
  assert.equal(brief.cards.some((card) => card.label === "Out-of-stock records"), false);
});
