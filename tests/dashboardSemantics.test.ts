import assert from "node:assert/strict";
import testCase from "node:test";
import type { Product } from "../src/services/catalog.ts";
import { fetchCatalog } from "../src/services/catalog.ts";
import { canSortByPrimaryMeasure, getCatalogSignalLabel, getCatalogSignalValue } from "../src/domain/dashboardSemantics.ts";

const product = (overrides: Partial<Product> = {}): Product => ({
  id: "record-1", name: "Sample", brand: "Brand", category: "Food",
  price: null, rating: null, stock: null, reviews: null, discount: null,
  measurements: [], ...overrides,
}) as Product;

testCase("activity labels and values keep provider semantics separate", () => {
  assert.equal(getCatalogSignalLabel("openfood"), "Scans");
  assert.equal(getCatalogSignalValue(product({ scanCount: 1200 }), "openfood"), "1.2K");
  assert.equal(getCatalogSignalLabel("mercadolibre"), "Units sold");
  assert.equal(getCatalogSignalValue(product({ salesCount: 12 }), "mercadolibre"), "12");
  assert.equal(getCatalogSignalLabel("coingecko"), "24h volume (USD)");
  assert.equal(getCatalogSignalValue(product({ marketVolume: 2500000 }), "coingecko"), "2.5M");
});

testCase("binary book availability preserves missing status", () => {
  assert.equal(getCatalogSignalValue(product({ stock: 1 }), "webdata"), "In stock");
  assert.equal(getCatalogSignalValue(product({ stock: 0 }), "webdata"), "Out of stock");
  assert.equal(getCatalogSignalValue(product({ stock: null }), "webdata"), "Not reported");
});

testCase("food package quantity sorting is blocked across incompatible units", () => {
  const grams = product({ measurements: [{ kind: "package_quantity", value: 500, unit: "g" }] });
  const kilograms = product({ measurements: [{ kind: "package_quantity", value: 1, unit: "kg" }] });
  const missingUnit = product({ measurements: [{ kind: "package_quantity", value: 500, unit: null }] });
  const anotherGrams = product({ id: "record-2", measurements: [{ kind: "package_quantity", value: 250, unit: "g" }] });
  assert.equal(canSortByPrimaryMeasure([grams, anotherGrams], "openfood"), true);
  assert.equal(canSortByPrimaryMeasure([grams, kilograms], "openfood"), false);
  assert.equal(canSortByPrimaryMeasure([grams, missingUnit], "openfood"), false);
});

testCase("publication years and currency-denominated prices remain sortable", () => {
  const year = product({ measurements: [{ kind: "publication_year", value: 2020 }] });
  const price = product({ measurements: [{ kind: "price", value: 10, currency: "USD" }] });
  assert.equal(canSortByPrimaryMeasure([year], "openlibrary"), true);
  assert.equal(canSortByPrimaryMeasure([price], "dummy"), true);
});

testCase("an empty DummyJSON search browses the catalog endpoint instead of searching for a blank term", async () => {
  const originalFetch = globalThis.fetch;
  let requestedUrl = "";
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    requestedUrl = String(input);
    return new Response(JSON.stringify({ products: [] }), { status: 200 });
  }) as typeof fetch;
  try {
    await fetchCatalog("dummy", "", { category: "All categories", limit: 10 });
    assert.match(requestedUrl, /dummyjson\.com\/products\?limit=10/);
    assert.doesNotMatch(requestedUrl, /\/search\?/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
