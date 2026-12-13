import assert from "node:assert/strict";
import test from "node:test";
import { normalizeCatalog } from "../src/services/catalog.ts";
import { isValidMeasurement } from "../src/domain/catalog.ts";

const record = (overrides: Record<string, unknown> = {}) => ({
  id: 1,
  name: "Sample item",
  brand: "Sample brand",
  category: "Sample category",
  price: null,
  rating: null,
  stock: null,
  reviews: null,
  discount: null,
  ...overrides,
});

test("retail prices retain their source currency", () => {
  const usd = normalizeCatalog("dummy", [record({ price: 12.5 }) as never])[0];
  const brl = normalizeCatalog("mercadolibre", [record({ price: 99.9 }) as never])[0];

  assert.deepEqual(usd.measurements, [{ kind: "price", value: 12.5, currency: "USD" }]);
  assert.deepEqual(brl.measurements, [{ kind: "price", value: 99.9, currency: "BRL" }]);
  assert.equal(brl.rating, null);
});

test("crypto market metrics remain distinct from ratings and inventory", () => {
  const [coin] = normalizeCatalog("coingecko", [record({
    price: 42000,
    marketCap: 800000000,
    marketVolume: 12000000,
    circulatingSupply: 19000000,
  }) as never]);

  assert.deepEqual(coin.measurements, [
    { kind: "crypto_price", value: 42000, currency: "USD" },
    { kind: "market_cap", value: 800000000, currency: "USD" },
    { kind: "market_volume", value: 12000000, currency: "USD" },
    { kind: "circulating_supply", value: 19000000, unit: "tokens" },
  ]);
  assert.equal(coin.rating, null);
  assert.equal(coin.stock, null);
  assert.equal(coin.reviews, null);
});

test("publication year is not represented as a retail price", () => {
  const [book] = normalizeCatalog("openlibrary", [record({
    publicationYear: 1994,
    rating: 4.2,
    ratingCount: 120,
  }) as never]);

  assert.deepEqual(book.measurements, [{ kind: "publication_year", value: 1994 }]);
  assert.equal(book.price, null);
  assert.equal(book.ratingCount, 120);
});

test("food package quantity and nutrition score are separate from price and rating", () => {
  const [food] = normalizeCatalog("openfood", [record({
    packageQuantity: { value: 500, unit: "g" },
    nutritionScore: 8.1,
    scanCount: 25,
  }) as never]);

  assert.deepEqual(food.measurements, [{ kind: "package_quantity", value: 500, unit: "g" }]);
  assert.equal(food.price, null);
  assert.equal(food.rating, null);
  assert.equal(food.nutritionScore, 8.1);
  assert.equal(food.scanCount, 25);
});

test("missing provider metrics stay null rather than becoming zero", () => {
  const [item] = normalizeCatalog("makeup", [record({
    price: 8.99,
    rating: null,
    stock: null,
    reviews: null,
  }) as never]);

  assert.equal(item.rating, null);
  assert.equal(item.stock, null);
  assert.equal(item.reviews, null);
});

test("normalization drops blank names and deduplicates equivalent records", () => {
  const items = normalizeCatalog("dummy", [
    record({ name: "   " }),
    record({ name: "Sample item", price: 10 }),
    record({ name: "Sample item", price: 20 }),
  ] as never);

  assert.equal(items.length, 1);
  assert.equal(items[0].price, 10);
});

test("measurement validation rejects negative values and missing units", () => {
  assert.equal(isValidMeasurement({ kind: "price", value: 1, currency: "USD" }), true);
  assert.equal(isValidMeasurement({ kind: "price", value: -1, currency: "USD" }), false);
  assert.equal(isValidMeasurement({ kind: "package_quantity", value: 500, unit: null }), false);
});
