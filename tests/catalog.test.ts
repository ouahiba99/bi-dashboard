import assert from "node:assert/strict";
import test from "node:test";
import { fetchJsonWithTimeout, catalogCache, catalogCacheKey, fetchCatalog, getFallback, getProviderHealth, recordProviderHealth, subscribeProviderHealth, mercadoLibreBrand, normalizeCatalog, normalizeNutritionGrade } from "../src/services/catalog.ts";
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

test("provider requests retry rate limits and respect Retry-After", async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;

  globalThis.fetch = (async () => {
    calls += 1;
    if (calls === 1) {
      return new Response(JSON.stringify({ message: "slow down" }), {
        status: 429,
        headers: { "Content-Type": "application/json", "Retry-After": "0" },
      });
    }
    return new Response(JSON.stringify({ products: [] }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }) as typeof fetch;

  try {
    const result = await fetchJsonWithTimeout("https://provider.example.test/items");
    assert.deepEqual(result, { products: [] });
    assert.equal(calls, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("provider requests do not retry permanent client errors", async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;

  globalThis.fetch = (async () => {
    calls += 1;
    return new Response("not found", { status: 404 });
  }) as typeof fetch;

  try {
    await assert.rejects(
      fetchJsonWithTimeout("https://provider.example.test/missing"),
      /Request failed \(404\)/
    );
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("provider retries are bounded to the configured number of attempts", async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;

  globalThis.fetch = (async () => {
    calls += 1;
    return new Response("provider unavailable", {
      status: 503,
      headers: { "Retry-After": "0" },
    });
  }) as typeof fetch;

  try {
    await assert.rejects(
      fetchJsonWithTimeout("https://provider.example.test/items", undefined, 8000, 2),
      /Request failed \(503\)/
    );
    assert.equal(calls, 3);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("invalid JSON is not retried as a transient provider failure", async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;

  globalThis.fetch = (async () => {
    calls += 1;
    return new Response("{invalid json", {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }) as typeof fetch;

  try {
    await assert.rejects(
      fetchJsonWithTimeout("https://provider.example.test/items"),
      SyntaxError
    );
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("provider retry delays can be cancelled by the caller", async () => {
  const originalFetch = globalThis.fetch;
  const controller = new AbortController();
  let calls = 0;

  globalThis.fetch = (async () => {
    calls += 1;
    return new Response("temporarily unavailable", {
      status: 503,
      headers: { "Retry-After": "10" },
    });
  }) as typeof fetch;

  try {
    const request = fetchJsonWithTimeout(
      "https://provider.example.test/items",
      controller.signal
    );
    await new Promise((resolve) => globalThis.setTimeout(resolve, 0));
    controller.abort();
    await assert.rejects(request, { name: "AbortError" });
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("catalog cache preserves the original provider fetch timestamp", () => {
  const key = catalogCacheKey("dummy", "provenance-check", "All categories", 1);
  const fetchedAt = 1_797_000_000_000;

  catalogCache.set(key, [], 60_000, fetchedAt);

  assert.deepEqual(catalogCache.get(key), []);
  assert.equal(catalogCache.getFetchedAt(key), fetchedAt);
  catalogCache.delete(key);
});

test("offline fallback data passes through the same normalization pipeline", () => {
  const emptyQueryFallback = getFallback("fake", "");
  assert.ok(emptyQueryFallback.length > 0);
  assert.equal(emptyQueryFallback[0].source, "fake");
  assert.deepEqual(emptyQueryFallback[0].measurements, [
    { kind: "price", value: 109.95, currency: "USD" },
  ]);
  assert.equal(typeof emptyQueryFallback[0].completeness, "number");
  assert.equal("qualityScore" in emptyQueryFallback[0], false);

  const unmatchedQueryFallback = getFallback("openlibrary", "no matching sample title");
  assert.ok(unmatchedQueryFallback.length > 0);
  assert.equal(unmatchedQueryFallback[0].source, "openlibrary");
  assert.deepEqual(unmatchedQueryFallback[0].measurements, [
    { kind: "publication_year", value: 2008 },
  ]);
});

test("incomplete optional provider metadata does not discard otherwise valid products", () => {
  const [item] = normalizeCatalog("makeup", [record({
    image: null,
    sourceUrl: 42,
    rating: 7,
    discount: 140,
    publicationYear: 2024.5,
  }) as never]);

  assert.ok(item);
  assert.equal(item.image, undefined);
  assert.equal(item.sourceUrl, null);
  assert.equal(item.rating, null);
  assert.equal(item.discount, null);
  assert.equal(item.publicationYear, null);
  assert.equal(item.completeness, 75);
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

test("food package quantity and categorical Nutri-Score grade stay separate from price and rating", () => {
  const [food] = normalizeCatalog("openfood", [record({
    packageQuantity: { value: 500, unit: "g" },
    nutritionGrade: "A",
    scanCount: 25,
  }) as never]);

  assert.deepEqual(food.measurements, [{ kind: "package_quantity", value: 500, unit: "g" }]);
  assert.equal(food.price, null);
  assert.equal(food.rating, null);
  assert.equal(food.nutritionGrade, "a");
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


test("Nutri-Score normalization accepts only source grades A through E", () => {
  assert.equal(normalizeNutritionGrade("A"), "a");
  assert.equal(normalizeNutritionGrade("e"), "e");
  assert.equal(normalizeNutritionGrade("unknown"), null);
  assert.equal(normalizeNutritionGrade(null), null);
});

test("Mercado Libre brand comes only from an explicit BRAND attribute", () => {
  assert.equal(mercadoLibreBrand([{ id: "BRAND", value_name: "Apple" }]), "Apple");
  assert.equal(mercadoLibreBrand([{ id: "MODEL", value_name: "iPhone 15" }]), "Unknown brand");
  assert.equal(mercadoLibreBrand(undefined), "Unknown brand");
});


test("catalog requests abort when their final consumer cancels", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = ((_input: RequestInfo | URL, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
    init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
  })) as typeof fetch;

  try {
    const controller = new AbortController();
    const pending = fetchCatalog("dummy", "abort-regression", {
      category: "All categories",
      limit: 1,
      signal: controller.signal,
    });
    controller.abort();
    await assert.rejects(pending, { name: "AbortError" });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("already-aborted catalog requests do not start network activity", async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = (async () => {
    calls += 1;
    return new Response(JSON.stringify({ products: [] }), { status: 200 });
  }) as typeof fetch;

  try {
    const controller = new AbortController();
    controller.abort();
    await assert.rejects(
      fetchCatalog("dummy", "already-aborted-regression", {
        category: "All categories",
        limit: 1,
        signal: controller.signal,
      }),
      { name: "AbortError" },
    );
    assert.equal(calls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});


test("one cancelled consumer does not interrupt another consumer's shared request", async () => {
  const originalFetch = globalThis.fetch;
  let networkSignal: AbortSignal | undefined;
  let resolveResponse: ((response: Response) => void) | undefined;
  globalThis.fetch = ((_input: RequestInfo | URL, init?: RequestInit) => {
    networkSignal = init?.signal ?? undefined;
    return new Promise<Response>((resolve) => { resolveResponse = resolve; });
  }) as typeof fetch;

  try {
    const firstController = new AbortController();
    const secondController = new AbortController();
    const options = { category: "All categories", limit: 1 };
    const first = fetchCatalog("dummy", "shared-abort-regression", { ...options, signal: firstController.signal });
    const second = fetchCatalog("dummy", "shared-abort-regression", { ...options, signal: secondController.signal });

    firstController.abort();
    await assert.rejects(first, { name: "AbortError" });
    assert.equal(networkSignal?.aborted, false);

    resolveResponse?.(new Response(JSON.stringify({ products: [] }), { status: 200 }));
    assert.deepEqual(await second, []);
    assert.equal(networkSignal?.aborted, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});


test("provider health records successful latency and recovery", () => {
  const before = getProviderHealth().openfood;
  recordProviderHealth("openfood", true, 120);
  const after = getProviderHealth().openfood;
  assert.equal(after.status, "healthy");
  assert.equal(after.requests, before.requests + 1);
  assert.equal(after.successes, before.successes + 1);
  assert.equal(after.failures, before.failures);
  assert.equal(after.lastLatencyMs, 120);
  assert.notEqual(after.averageLatencyMs, null);
  assert.ok(after.lastSuccessAt);
});

test("provider health degrades on failure and becomes unavailable after consecutive failures", () => {
  recordProviderHealth("fake", false, 250, new Error("HTTP 503"));
  assert.equal(getProviderHealth().fake.status, "degraded");
  recordProviderHealth("fake", false, 500, new Error("HTTP 503"));
  const unavailable = getProviderHealth().fake;
  assert.equal(unavailable.status, "unavailable");
  assert.equal(unavailable.failures, 2);
  assert.equal(unavailable.lastError, "HTTP 503");
  recordProviderHealth("fake", true, 90);
  assert.equal(getProviderHealth().fake.status, "healthy");
  assert.equal(getProviderHealth().fake.consecutiveFailures, 0);
});

test("provider health subscriptions notify consumers when metrics change", () => {
  let notifications = 0;
  const unsubscribe = subscribeProviderHealth(() => { notifications += 1; });
  try {
    recordProviderHealth("makeup", true, 45);
    assert.equal(notifications, 1);
  } finally {
    unsubscribe();
  }
});



test("Open Food Facts preserves complete barcode identifiers and drops records without them", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () => new Response(JSON.stringify({
    products: [
      { code: "001234567890", product_name: "Barcode one", brands: "Example", categories: "Food", product_quantity: "500 g" },
      { code: "991234567890", product_name: "Barcode two", brands: "Example", categories: "Food", product_quantity: "500 g" },
      { code: "00000000", product_name: "Zero barcode", brands: "Example", categories: "Food", product_quantity: "500 g" },
      { product_name: "Missing barcode", brands: "Example", categories: "Food", product_quantity: "500 g" },
    ],
  }), { status: 200, headers: { "Content-Type": "application/json" } })) as typeof fetch;

  try {
    const records = await fetchCatalog("openfood", "barcode-identity-regression", {
      category: "All categories",
      limit: 10,
    });
    assert.deepEqual(records.map((record) => record.id), ["001234567890", "991234567890", "00000000"]);
    assert.equal(new Set(records.map((record) => record.id)).size, 3);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("provider-native string identifiers survive normalization", () => {
  const [coin] = normalizeCatalog("coingecko", [record({ id: "bitcoin", name: "Bitcoin" }) as never]);
  const [book] = normalizeCatalog("openlibrary", [record({ id: "/works/OL123W", name: "A Book" }) as never]);
  assert.equal(coin.id, "bitcoin");
  assert.equal(book.id, "/works/OL123W");
});

test("separate provider records with the same title are not collapsed", () => {
  const items = normalizeCatalog("openlibrary", [
    record({ id: "/works/OL100W", name: "Collected Poems", brand: "A. Writer", category: "Poetry" }),
    record({ id: "/works/OL200W", name: "Collected Poems", brand: "A. Writer", category: "Poetry" }),
  ] as never);
  assert.equal(items.length, 2);
  assert.deepEqual(items.map((item) => item.id), ["/works/OL100W", "/works/OL200W"]);
});


test("cache keys are collision-safe when query and category contain separators", () => {
  const first = catalogCacheKey("dummy", "a|b", "c", 10);
  const second = catalogCacheKey("dummy", "a", "b|c", 10);
  assert.notEqual(first, second);
});

test("numeric and string provider identifiers remain distinct", () => {
  const items = normalizeCatalog("dummy", [
    record({ id: 1, name: "Numeric ID" }),
    record({ id: "1", name: "String ID" }),
  ] as never);
  assert.equal(items.length, 2);
  assert.deepEqual(items.map((item) => item.id), [1, "1"]);
});
