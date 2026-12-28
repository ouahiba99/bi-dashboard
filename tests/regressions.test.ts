import assert from "node:assert/strict";
import test from "node:test";
import { fetchCatalog, type Source } from "../src/services/catalog.ts";
import { ACTIVE_SOURCES, parseDashboardView } from "../src/engine/dashboardViewState.ts";

async function fetchWith(body: unknown, source: Source, query: string, category = "All categories", limit = 10) {
  const original = globalThis.fetch;
  const urls: string[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    urls.push(String(input));
    return new Response(JSON.stringify(body), { status: 200 });
  }) as typeof fetch;
  try {
    return { items: await fetchCatalog(source, query, { category, limit }), urls };
  } finally {
    globalThis.fetch = original;
  }
}

test("DummyJSON keeps the search term when a category is selected", async () => {
  const body = { products: [
    { id: 1, title: "Alpha Phone", category: "smartphones", price: 1 },
    { id: 2, title: "Beta Slate", category: "smartphones", price: 2 },
  ] };
  const { items } = await fetchWith(body, "dummy", "alpha", "smartphones");
  assert.deepEqual(items.map((p) => p.name), ["Alpha Phone"]);
});

for (const [source, body, category] of [
  ["openlibrary", { docs: [{ key: "/works/1", title: "Dune", subject: ["Arrakis"] }] }, "Science fiction"],
  ["openfood", { products: [{ code: "1", product_name: "Dune bar", categories_tags: ["en:cocoa-snacks"] }] }, "Snacks"],
  ["makeup", [{ id: 1, name: "Dune liner", product_type: "eyeliner" }], "Eyeliners"],
] as const) {
  test(`${source} results carry the selected category so the UI filter keeps them`, async () => {
    const { items } = await fetchWith(body, source, "dune", category);
    assert.equal(items[0]?.category, category);
  });
}

test("search looks beyond the display limit before truncating", async () => {
  const coins = Array.from({ length: 40 }, (_, i) => ({ id: `c${i}`, name: i === 35 ? "Needle" : `Coin ${i}`, symbol: "x", current_price: 1 }));
  const { items, urls } = await fetchWith(coins, "coingecko", "needle");
  assert.equal(items.length, 1);
  assert.match(urls[0], /per_page=250/);
});

test("barcodes sharing their last digits stay separate records", async () => {
  const body = { products: [
    { code: "1000012345678", product_name: "One" },
    { code: "2000012345678", product_name: "Two" },
  ] };
  const { items } = await fetchWith(body, "openfood", "collision");
  assert.equal(items.length, 2);
});

test("Makeup API zero prices are treated as unknown", async () => {
  const { items } = await fetchWith([{ id: 9, name: "Zero", price: "0.0" }], "makeup", "zero");
  assert.equal(items[0].price, null);
});

test("retired providers are not offered and old links open the default view", () => {
  assert.equal(ACTIVE_SOURCES.includes("mercadolibre"), false);
  assert.equal(parseDashboardView("?source=mercadolibre&q=tv").source, "dummy");
});
