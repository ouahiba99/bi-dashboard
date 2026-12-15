import assert from "node:assert/strict";
import test from "node:test";
import { fetchCatalog, type Source } from "../src/services/catalog.ts";

const options = { category: "All categories", limit: 5 };

async function withJsonResponse<T>(body: unknown, run: (url: string) => Promise<T>, status = 200) {
  const originalFetch = globalThis.fetch;
  let requestedUrl = "";
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    requestedUrl = String(input);
    return new Response(JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;

  try {
    return await run(requestedUrl);
  } finally {
    globalThis.fetch = originalFetch;
  }
}

const cases: Array<{
  source: Source;
  body: unknown;
  query: string;
  expectedName: string;
  expectedCategory: string;
  verify: (product: Awaited<ReturnType<typeof fetchCatalog>>[number]) => void;
}> = [
  {
    source: "dummy",
    query: "integration dummy",
    body: { products: [{ id: 101, title: "Integration Dummy Phone", brand: "Acme", category: "smartphones", price: 499, rating: 4.5, stock: 8, thumbnail: "https://img.example/dummy.jpg" }] },
    expectedName: "Integration Dummy Phone",
    expectedCategory: "smartphones",
    verify: (p) => assert.deepEqual(p.measurements, [{ kind: "price", value: 499, currency: "USD" }]),
  },
  {
    source: "fake",
    query: "integration fake",
    body: [{ id: 102, title: "Integration Fake Camera", category: "electronics", price: 89.5, rating: { rate: 4.1, count: 12 }, image: "https://img.example/fake.jpg" }],
    expectedName: "Integration Fake Camera",
    expectedCategory: "electronics",
    verify: (p) => assert.equal(p.ratingCount, 12),
  },
  {
    source: "mercadolibre",
    query: "integration mercado",
    body: { results: [{ id: "MLB123456789", title: "Integration Mercado Phone", domain_id: "MLB-CELLPHONES", category_id: "MLB1055", price: 1500, available_quantity: 4, attributes: [{ id: "BRAND", value_name: "Acme" }], permalink: "https://produto.mercadolivre.com.br/example" }] },
    expectedName: "Integration Mercado Phone",
    expectedCategory: "Smartphones",
    verify: (p) => {
      assert.equal(p.brand, "Acme");
      assert.deepEqual(p.measurements, [{ kind: "price", value: 1500, currency: "BRL" }]);
    },
  },
  {
    source: "platzi",
    query: "integration platzi",
    body: [{ id: 103, title: "Integration Platzi Desk", description: "Demo product", price: 120, category: { name: "Furniture", image: "https://img.example/category.jpg" }, images: ["https://img.example/desk.jpg"] }],
    expectedName: "Integration Platzi Desk",
    expectedCategory: "Furniture",
    verify: (p) => assert.equal(p.image, "https://img.example/desk.jpg"),
  },
  {
    source: "coingecko",
    query: "integration coin",
    body: [{ id: "integration-coin", name: "Integration Coin", symbol: "itc", current_price: 2.5, market_cap: 2500000, total_volume: 125000, circulating_supply: 1000000, image: "https://img.example/coin.png" }],
    expectedName: "Integration Coin",
    expectedCategory: "Crypto Assets",
    verify: (p) => assert.deepEqual(p.measurements, [
      { kind: "crypto_price", value: 2.5, currency: "USD" },
      { kind: "market_cap", value: 2500000, currency: "USD" },
      { kind: "market_volume", value: 125000, currency: "USD" },
      { kind: "circulating_supply", value: 1000000, unit: "tokens" },
    ]),
  },
  {
    source: "makeup",
    query: "integration makeup",
    body: [{ id: 104, name: "Integration Makeup Lipstick", brand: "Acme Beauty", product_type: "lipstick", price: "12.50", rating: "4.2", image_link: "https://img.example/lipstick.jpg", product_link: "https://makeup.example/product/104" }],
    expectedName: "Integration Makeup Lipstick",
    expectedCategory: "Lipstick",
    verify: (p) => {
      assert.equal(p.price, 12.5);
      assert.equal(p.sourceUrl, "https://makeup.example/product/104");
    },
  },
  {
    source: "openlibrary",
    query: "integration library",
    body: { docs: [{ key: "/works/OL123W", title: "Integration Library Guide", author_name: ["A. Author"], first_publish_year: 2021, ratings_average: 4.3, ratings_count: 18, cover_i: 123, subject: ["Computer programming"] }] },
    expectedName: "Integration Library Guide",
    expectedCategory: "Computer Programming",
    verify: (p) => {
      assert.deepEqual(p.measurements, [{ kind: "publication_year", value: 2021 }]);
      assert.equal(p.ratingCount, 18);
    },
  },
  {
    source: "openfood",
    query: "integration food",
    body: { products: [{ code: "123456789", product_name: "Integration Food Cereal", brands: "Acme Foods", categories_tags: ["en:breakfast-cereals"], product_quantity: "450 g", nutriscore_grade: "b", unique_scans_n: 33, image_small_url: "https://img.example/cereal.jpg", url: "https://world.openfoodfacts.org/product/123456789" }] },
    expectedName: "Integration Food Cereal",
    expectedCategory: "Breakfast Cereals",
    verify: (p) => {
      assert.deepEqual(p.measurements, [{ kind: "package_quantity", value: 450, unit: "g" }]);
      assert.equal(p.nutritionGrade, "b");
      assert.equal(p.scanCount, 33);
    },
  },
];

for (const scenario of cases) {
  test(`${scenario.source} adapter maps a representative provider response`, async () => {
    await withJsonResponse(scenario.body, async () => {
      const products = await fetchCatalog(scenario.source, scenario.query, options);
      assert.equal(products.length, 1);
      assert.equal(products[0].source, scenario.source);
      assert.equal(products[0].name, scenario.expectedName);
      assert.equal(products[0].category, scenario.expectedCategory);
      scenario.verify(products[0]);
    });
  });
}

const emptyResponses: Array<{ source: Source; body: unknown }> = [
  { source: "dummy", body: { products: [] } },
  { source: "fake", body: [] },
  { source: "mercadolibre", body: { results: [] } },
  { source: "platzi", body: [] },
  { source: "coingecko", body: [] },
  { source: "makeup", body: [] },
  { source: "openlibrary", body: { docs: [] } },
  { source: "openfood", body: { products: [] } },
];

for (const scenario of emptyResponses) {
  test(`${scenario.source} adapter handles an empty provider result`, async () => {
    await withJsonResponse(scenario.body, async () => {
      const products = await fetchCatalog(scenario.source, `empty-${scenario.source}`, options);
      assert.deepEqual(products, []);
    });
  });
}

test("provider HTTP errors are surfaced to the caller", async () => {
  await withJsonResponse({ message: "rate limited" }, async () => {
    await assert.rejects(
      fetchCatalog("dummy", "http-error-regression", options),
      /Request failed \(429\)/,
    );
  }, 429);
});

test("invalid provider JSON is rejected instead of being treated as an empty catalog", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () => new Response("{invalid json", {
    status: 200,
    headers: { "content-type": "application/json" },
  })) as typeof fetch;

  try {
    await assert.rejects(
      fetchCatalog("dummy", "invalid-json-regression", options),
      SyntaxError,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
