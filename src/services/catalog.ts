import { z } from "zod";

import type { Measurement, Source } from "../domain/catalog";
export type { Source } from "../domain/catalog";
import { fetchWebBooksDataset, mapWebBooksRows } from "./webBooks.ts";

export type Product = {
  /** Provider-native identifier; strings preserve IDs that are not numeric. */
  id: number | string;
  name: string;
  brand: string;
  category: string;
  tags?: string[];
  /** @deprecated Use measurements; retained temporarily for the existing UI migration. */
  price: number | null;
  rating: number | null;
  stock: number | null;
  reviews: number | null;
  discount: number | null;
  image?: string;
  source?: Source;
  measureLabel?: string;
  currency?: "USD" | "BRL" | "GBP" | "NONE";
  measurements?: Measurement[];
  publicationYear?: number | null;
  packageQuantity?: { value: number; unit: string | null } | null;
  marketCap?: number | null;
  marketVolume?: number | null;
  circulatingSupply?: number | null;
  nutritionGrade?: "a" | "b" | "c" | "d" | "e" | null;
  scanCount?: number | null;
  salesCount?: number | null;
  ratingCount?: number | null;
  sourceUrl?: string | null;
  completeness?: number;
};

const measurementSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("price"), value: z.number().finite().nonnegative(), currency: z.string().min(1) }),
  z.object({ kind: z.literal("crypto_price"), value: z.number().finite().nonnegative(), currency: z.string().min(1) }),
  z.object({ kind: z.literal("market_cap"), value: z.number().finite().nonnegative(), currency: z.string().min(1) }),
  z.object({ kind: z.literal("market_volume"), value: z.number().finite().nonnegative(), currency: z.string().min(1) }),
  z.object({ kind: z.literal("publication_year"), value: z.number().int().min(0) }),
  z.object({ kind: z.literal("package_quantity"), value: z.number().finite().nonnegative(), unit: z.string().nullable() }),
  z.object({ kind: z.literal("circulating_supply"), value: z.number().finite().nonnegative(), unit: z.string().min(1) }),
]);

const productSchema = z.object({
  id: z.union([z.number().finite().nonnegative(), z.string().trim().min(1)]),
  name: z.string().trim().min(1),
  brand: z.string().trim().min(1),
  category: z.string().trim().min(1),
  tags: z.array(z.string()).optional(),
  price: z.number().finite().nonnegative().nullable(),
  rating: z.number().finite().min(0).max(5).nullable(),
  stock: z.number().finite().nonnegative().nullable(),
  reviews: z.number().finite().nonnegative().nullable(),
  discount: z.number().finite().min(0).max(100).nullable(),
  image: z.string().optional(),
  source: z.enum(["dummy", "fake", "mercadolibre", "platzi", "openlibrary", "openfood", "coingecko", "makeup", "webdata"]),
  measureLabel: z.string(),
  currency: z.enum(["USD", "BRL", "GBP", "NONE"]),
  measurements: z.array(measurementSchema),
  publicationYear: z.number().int().nullable(),
  packageQuantity: z.object({ value: z.number(), unit: z.string().nullable() }).nullable(),
  marketCap: z.number().nullable(),
  marketVolume: z.number().nullable(),
  circulatingSupply: z.number().nullable(),
  nutritionGrade: z.enum(["a", "b", "c", "d", "e"]).nullable(),
  scanCount: z.number().nullable(),
  salesCount: z.number().nullable(),
  ratingCount: z.number().nullable(),
  sourceUrl: z.string().nullable(),
  completeness: z.number().min(0).max(100),
});

export type FetchOptions = { category: string; limit: number; signal?: AbortSignal };

function optionalNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function normalizeNutritionGrade(value: unknown): "a" | "b" | "c" | "d" | "e" | null {
  const grade = String(value ?? "").trim().toLowerCase();
  return grade === "a" || grade === "b" || grade === "c" || grade === "d" || grade === "e" ? grade : null;
}

export function mercadoLibreBrand(attributes: any[] | undefined): string {
  const brand = (attributes ?? []).find((attribute) =>
    String(attribute.id ?? "").toUpperCase() === "BRAND" ||
    String(attribute.name ?? "").trim().toLowerCase() === "brand"
  );
  return String(brand?.value_name ?? "").trim() || "Unknown brand";
}

export type ProviderHealthStatus = "unknown" | "healthy" | "degraded" | "unavailable";
export type ProviderHealth = {
  status: ProviderHealthStatus;
  requests: number;
  successes: number;
  failures: number;
  consecutiveFailures: number;
  lastLatencyMs: number | null;
  averageLatencyMs: number | null;
  lastSuccessAt: number | null;
  lastCheckedAt: number | null;
  lastError: string | null;
};

const emptyProviderHealth = (): ProviderHealth => ({
  status: "unknown", requests: 0, successes: 0, failures: 0,
  consecutiveFailures: 0, lastLatencyMs: null, averageLatencyMs: null,
  lastSuccessAt: null, lastCheckedAt: null, lastError: null,
});
const providerHealth: Record<Source, ProviderHealth> = {
  dummy: emptyProviderHealth(), fake: emptyProviderHealth(),
  mercadolibre: emptyProviderHealth(), platzi: emptyProviderHealth(),
  openlibrary: emptyProviderHealth(), openfood: emptyProviderHealth(),
  coingecko: emptyProviderHealth(), makeup: emptyProviderHealth(),
  webdata: emptyProviderHealth(),
};
const providerHealthListeners = new Set<() => void>();

export function getProviderHealth(): Record<Source, ProviderHealth> {
  return Object.fromEntries(Object.entries(providerHealth).map(([key, value]) => [key, { ...value }])) as Record<Source, ProviderHealth>;
}

export function subscribeProviderHealth(listener: () => void): () => void {
  providerHealthListeners.add(listener);
  return () => providerHealthListeners.delete(listener);
}

export function recordProviderHealth(source: Source, success: boolean, latencyMs: number, error?: unknown): void {
  const current = providerHealth[source];
  const requests = current.requests + 1;
  const successes = current.successes + (success ? 1 : 0);
  const failures = current.failures + (success ? 0 : 1);
  const consecutiveFailures = success ? 0 : current.consecutiveFailures + 1;
  const averageLatencyMs = current.averageLatencyMs === null
    ? Math.round(latencyMs)
    : Math.round(((current.averageLatencyMs * current.requests) + latencyMs) / requests);
  providerHealth[source] = {
    ...current,
    status: success ? "healthy" : consecutiveFailures >= 2 ? "unavailable" : "degraded",
    requests, successes, failures, consecutiveFailures,
    lastLatencyMs: Math.round(latencyMs), averageLatencyMs,
    lastSuccessAt: success ? Date.now() : current.lastSuccessAt,
    lastCheckedAt: Date.now(),
    lastError: success ? null : error instanceof Error ? error.message : "Provider request failed",
  };
  providerHealthListeners.forEach((notify) => notify());
}

export const sources = {
  dummy: { label: "DummyJSON", short: "DJ", hint: "Marketplace catalog" },
  fake: { label: "Fake Store", short: "FS", hint: "Retail products" },
  mercadolibre: { label: "Mercado Libre", short: "ML", hint: "Latin American marketplace" },
  platzi: { label: "Platzi Store", short: "PS", hint: "Demo marketplace catalog" },
  openlibrary: { label: "Open Library", short: "OL", hint: "Books marketplace catalog" },
  openfood: { label: "Open Food Facts", short: "OFF", hint: "Food catalog" },
  coingecko: { label: "CoinGecko", short: "CG", hint: "Crypto asset marketplace" },
  makeup: { label: "Makeup API", short: "MU", hint: "Beauty product catalog" },
  webdata: { label: "Web data", short: "WEB", hint: "Daily scraped book catalog · GBP" },
} as const;

export const sourceTaxonomy: Record<Source, { categories: string[]; tags: string[] }> = {
  dummy: { categories: ["beauty", "fragrances", "furniture", "groceries", "home-decoration", "kitchen-accessories", "laptops", "mens-shirts", "mens-shoes", "mens-watches", "mobile-accessories", "motorcycle", "skin-care", "smartphones", "sports-accessories", "sunglasses", "tablets", "tops", "vehicle", "womens-bags", "womens-dresses", "womens-jewellery", "womens-shoes", "womens-watches"], tags: ["apple", "samsung", "laptop", "phone", "beauty", "food", "fashion", "furniture", "electronics", "accessories"] },
  fake: { categories: ["electronics", "jewelery", "men's clothing", "women's clothing"], tags: ["men", "women", "clothing", "electronics", "jewelry", "jewelery", "accessories", "bags", "shirts", "jackets"] },
  mercadolibre: { categories: ["Smartphones", "Computers", "Electronics", "Fashion", "Home", "Sports", "Vehicles", "Books", "Toys"], tags: ["new", "used", "free-shipping", "seller", "official-store", "discounted"] },
  platzi: { categories: ["Clothes", "Electronics", "Furniture", "Shoes", "Miscellaneous"], tags: ["clothes", "electronics", "furniture", "shoes", "sale"] },
  openlibrary: { categories: ["Fiction", "Science fiction", "Fantasy", "Biography", "History", "Computer programming", "Romance", "Mystery", "Poetry", "Philosophy", "Self-help"], tags: ["classic", "children", "nonfiction", "education", "science", "biography", "history", "novel", "poetry", "technology"] },
  openfood: { categories: ["Beverages", "Breakfast cereals", "Bread", "Cheeses", "Chocolate", "Dairy", "Desserts", "Fruits", "Pasta", "Snacks", "Soups", "Vegetables"], tags: ["organic", "vegan", "vegetarian", "gluten-free", "dairy-free", "fair-trade", "no-added-sugar", "high-protein", "nut-free"] },
  coingecko: { categories: ["Layer 1", "DeFi", "Meme", "Stablecoins", "NFT", "Exchange", "Gaming", "Privacy"], tags: ["crypto", "token", "coin", "blockchain", "defi", "stablecoin", "meme", "nft"] },
  makeup: { categories: ["Lipstick", "Foundation", "Mascara", "Blush", "Eyeshadow", "Bronzer", "Eyeliner"], tags: ["maybelline", "l'oreal", "revlon", "nyx", "organic", "natural", "vegan", "gluten-free", "cruelty-free"] },
  webdata: { categories: [], tags: [] },
};

export const sourceMetadata: Record<Source, { measureLabel: string; currency: "USD" | "BRL" | "GBP" | "NONE"; healthLabel: string }> = {
  dummy: { measureLabel: "Price", currency: "USD", healthLabel: "Marketplace" },
  fake: { measureLabel: "Price", currency: "USD", healthLabel: "Retail" },
  mercadolibre: { measureLabel: "Price", currency: "BRL", healthLabel: "Marketplace · Brazil" },
  platzi: { measureLabel: "Price", currency: "USD", healthLabel: "Demo marketplace" },
  openlibrary: { measureLabel: "Publication year", currency: "NONE", healthLabel: "Library" },
  openfood: { measureLabel: "Package quantity", currency: "NONE", healthLabel: "Food catalog" },
  coingecko: { measureLabel: "Crypto price", currency: "USD", healthLabel: "Crypto market" },
  makeup: { measureLabel: "Price", currency: "USD", healthLabel: "Beauty catalog" },
  webdata: { measureLabel: "Book price", currency: "GBP", healthLabel: "Scraped snapshot" },
};

export function humanize(value: string) {
  return value.replace(/^(en|fr|es):/, "").replace(/[_-]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase()).trim();
}

class CatalogCache {
  private entries = new Map<string, { value: Product[]; expiresAt: number; fetchedAt: number }>();
  get(key: string): Product[] | undefined {
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt < Date.now()) { this.entries.delete(key); return undefined; }
    return entry.value;
  }
  set(key: string, value: Product[], ttlMs = 5 * 60 * 1000, fetchedAt = Date.now()) {
    this.entries.set(key, { value, expiresAt: Date.now() + ttlMs, fetchedAt });
  }
  getFetchedAt(key: string): number | undefined {
    const entry = this.entries.get(key);
    if (!entry || entry.expiresAt < Date.now()) return undefined;
    return entry.fetchedAt;
  }
  delete(key: string) { this.entries.delete(key); }
}
export const catalogCache = new CatalogCache();

class ProviderResponseError extends Error {
  readonly status: number;
  readonly retryAfterMs: number | null;

  constructor(message: string, status: number, retryAfterMs: number | null) {
    super(message);
    this.status = status;
    this.retryAfterMs = retryAfterMs;
    this.name = "ProviderResponseError";
  }
}

function parseRetryAfter(value: string | null): number | null {
  if (!value) return null;
  const seconds = Number(value);
  const delay = Number.isFinite(seconds)
    ? seconds * 1000
    : Date.parse(value) - Date.now();
  return Number.isFinite(delay) ? Math.min(15_000, Math.max(0, delay)) : null;
}

function waitForRetry(delayMs: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.reject(new DOMException("The request was cancelled", "AbortError"));
  return new Promise((resolve, reject) => {
    const timer = globalThis.setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, delayMs);
    const onAbort = () => {
      globalThis.clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      reject(new DOMException("The request was cancelled", "AbortError"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

const RETRYABLE_HTTP_STATUSES = new Set([408, 425, 429, 500, 502, 503, 504]);

export async function fetchJsonWithTimeout(
  url: string,
  signal?: AbortSignal,
  timeoutMs = 8000,
  maxRetries = 2
): Promise<any> {
  let attempt = 0;

  while (true) {
    if (signal?.aborted) throw new DOMException("The request was cancelled", "AbortError");

    const controller = new AbortController();
    const abortFromCaller = () => controller.abort();
    signal?.addEventListener("abort", abortFromCaller, { once: true });
    const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) {
        throw new ProviderResponseError(
          `Request failed (${response.status})`,
          response.status,
          parseRetryAfter(response.headers.get("Retry-After"))
        );
      }

      // Keep the timeout active until the response body has been fully consumed.
      return await response.json();
    } catch (error) {
      if (signal?.aborted) throw new DOMException("The request was cancelled", "AbortError");
      if (controller.signal.aborted) {
        error = new Error("The source took too long to respond");
      }

      const retryable = error instanceof ProviderResponseError
        ? RETRYABLE_HTTP_STATUSES.has(error.status)
        : error instanceof TypeError || (error instanceof Error && error.message === "The source took too long to respond");

      if (!retryable || attempt >= maxRetries) throw error;

      const retryAfter = error instanceof ProviderResponseError ? error.retryAfterMs : null;
      const backoff = Math.min(4000, 300 * (2 ** attempt));
      attempt += 1;
      await waitForRetry(retryAfter ?? backoff, signal);
    } finally {
      globalThis.clearTimeout(timer);
      signal?.removeEventListener("abort", abortFromCaller);
    }
  }
}

function mercadoCategory(domainId: string | undefined, title: string) {
  const text = `${domainId ?? ""} ${title}`.toLowerCase();
  if (/phone|iphone|smartphone|celular|mobile/.test(text)) return "Smartphones";
  if (/computer|notebook|laptop|tablet/.test(text)) return "Computers";
  if (/tv|camera|headphone|speaker|electronics|console/.test(text)) return "Electronics";
  if (/shirt|shoe|fashion|clothing|dress|bag|watch|jewel/.test(text)) return "Fashion";
  if (/furniture|home|garden|kitchen|appliance/.test(text)) return "Home";
  if (/sport|fitness|bicycle/.test(text)) return "Sports";
  if (/car|motor|vehicle|tire/.test(text)) return "Vehicles";
  if (/book|literature/.test(text)) return "Books";
  if (/toy|game/.test(text)) return "Toys";
  return "Electronics";
}

export function normalizeCatalog(source: Source, records: Product[]): Product[] {
  const metadata = sourceMetadata[source];
  const deduplicated = new Map<string, Product>();

  for (const record of records) {
    const name = String(record.name ?? "").trim();
    if (!name) continue;

    // Provider IDs distinguish separate editions/listings that happen to share a title.
    const rawId = record.id;
    const stableId = typeof rawId === "string" ? rawId.trim() : rawId;
    if ((typeof stableId !== "string" || !stableId) && (typeof stableId !== "number" || !Number.isFinite(stableId) || stableId < 0)) continue;
    const key = JSON.stringify([typeof stableId, stableId]);
    const finiteOrNull = (value: unknown): number | null => {
      if (value === null || value === undefined || value === "") return null;
      const number = Number(value);
      return Number.isFinite(number) && number >= 0 ? number : null;
    };
    const category = String(record.category || "Other").trim() || "Other";
    const brand = String(record.brand || "Unknown brand").trim() || "Unknown brand";
    const tags = [...new Set((record.tags ?? []).map((tag) => String(tag).trim().toLowerCase()).filter(Boolean))];
    const price = finiteOrNull(record.price);
    const ratingValue = finiteOrNull(record.rating);
    const discountValue = finiteOrNull(record.discount);
    const publicationYearValue = finiteOrNull(record.publicationYear);
    const publicationYear = publicationYearValue !== null && Number.isInteger(publicationYearValue)
      ? publicationYearValue
      : null;
    const packageQuantity = record.packageQuantity && finiteOrNull(record.packageQuantity.value) !== null
      ? { value: Number(record.packageQuantity.value), unit: typeof record.packageQuantity.unit === "string" && record.packageQuantity.unit.trim() ? record.packageQuantity.unit.trim() : null }
      : null;
    const marketCap = finiteOrNull(record.marketCap);
    const marketVolume = finiteOrNull(record.marketVolume);
    const circulatingSupply = finiteOrNull(record.circulatingSupply);
    const image = typeof record.image === "string" && record.image.trim()
      ? record.image.trim()
      : undefined;
    const sourceUrl = typeof record.sourceUrl === "string" && record.sourceUrl.trim()
      ? record.sourceUrl.trim()
      : null;

    const measurements: Measurement[] = [];
    if (price !== null && (source === "dummy" || source === "fake" || source === "mercadolibre" || source === "platzi" || source === "makeup" || source === "webdata")) {
      measurements.push({ kind: "price", value: price, currency: source === "mercadolibre" ? "BRL" : source === "webdata" ? "GBP" : "USD" });
    }
    if (publicationYear !== null) measurements.push({ kind: "publication_year", value: publicationYear });
    if (packageQuantity) measurements.push({ kind: "package_quantity", ...packageQuantity });
    if (source === "coingecko" && price !== null) measurements.push({ kind: "crypto_price", value: price, currency: "USD" });
    if (marketCap !== null) measurements.push({ kind: "market_cap", value: marketCap, currency: "USD" });
    if (marketVolume !== null) measurements.push({ kind: "market_volume", value: marketVolume, currency: "USD" });
    if (circulatingSupply !== null) measurements.push({ kind: "circulating_supply", value: circulatingSupply, unit: "tokens" });

    const normalized: Product = {
      ...record,
      id: stableId,
      name,
      brand,
      category,
      tags,
      price,
      rating: ratingValue !== null && ratingValue <= 5 ? ratingValue : null,
      stock: finiteOrNull(record.stock),
      reviews: finiteOrNull(record.reviews),
      discount: discountValue !== null && discountValue <= 100 ? discountValue : null,
      source,
      measureLabel: metadata.measureLabel,
      currency: source === "mercadolibre" ? "BRL" : metadata.currency,
      image,
      measurements,
      publicationYear,
      packageQuantity,
      marketCap,
      marketVolume,
      circulatingSupply,
      nutritionGrade: normalizeNutritionGrade(record.nutritionGrade),
      scanCount: finiteOrNull(record.scanCount),
      salesCount: finiteOrNull(record.salesCount),
      ratingCount: finiteOrNull(record.ratingCount),
      sourceUrl,
      completeness: 0,
    };

    const expectedFields = [normalized.name, normalized.brand !== "Unknown brand", normalized.category !== "Other", Boolean(normalized.image)];
    normalized.completeness = Math.round((expectedFields.filter(Boolean).length / expectedFields.length) * 100);

    const result = productSchema.safeParse(normalized);
    if (!result.success) continue;
    if (!deduplicated.has(key)) deduplicated.set(key, normalized);
  }

  return [...deduplicated.values()].slice(0, 100);
}

const adapters: Record<Source, (query: string, options: FetchOptions) => Promise<Product[]>> = {
  dummy: async (query, options) => {
    const needle = query.trim().toLowerCase();
    const inCategory = options.category !== "All categories";
    // The category endpoint has no search parameter, so fetch the whole category and filter locally.
    const url = inCategory
      ? `https://dummyjson.com/products/category/${encodeURIComponent(options.category)}?limit=0&sortBy=rating&order=desc`
      : needle
        ? `https://dummyjson.com/products/search?q=${encodeURIComponent(query.trim())}&limit=${options.limit}&sortBy=rating&order=desc`
        : `https://dummyjson.com/products?limit=${options.limit}&sortBy=rating&order=desc`;
    const data = await fetchJsonWithTimeout(url, options.signal);
    if (inCategory && needle) {
      data.products = (data.products ?? []).filter((p: any) =>
        `${p.title ?? ""} ${p.brand ?? ""} ${p.category ?? ""} ${p.description ?? ""} ${(p.tags ?? []).join(" ")}`.toLowerCase().includes(needle));
    }
    data.products = (data.products ?? []).slice(0, options.limit);
    return (data.products ?? []).map((p: any) => ({ id: p.id, name: p.title, brand: p.brand || "Unbranded", category: p.category, tags: [...new Set([p.category, p.brand, ...(p.tags ?? [])].filter(Boolean).map((tag: string) => tag.toLowerCase()))], price: optionalNumber(p.price), rating: optionalNumber(p.rating), stock: optionalNumber(p.stock), reviews: Array.isArray(p.reviews) ? p.reviews.length : optionalNumber(p.reviews), discount: optionalNumber(p.discountPercentage), image: p.thumbnail, sourceUrl: `https://dummyjson.com/products/${p.id}` }));
  },
  fake: async (query, options) => {
    const category = options.category !== "All categories" ? `/category/${encodeURIComponent(options.category)}` : "";
    const data = await fetchJsonWithTimeout(`https://fakestoreapi.com/products${category}`, options.signal);
    const needle = query.trim().toLowerCase();
    return (data as any[]).filter((p) => !needle || `${p.title} ${p.category} ${p.description}`.toLowerCase().includes(needle)).slice(0, options.limit).map((p) => ({ id: p.id, name: p.title, brand: p.category, category: p.category, tags: [p.category, p.category.includes("men") ? "men" : p.category.includes("women") ? "women" : p.category, p.category.includes("jewel") ? "jewelry" : ""].filter(Boolean), price: optionalNumber(p.price), rating: optionalNumber(p.rating?.rate), stock: null, reviews: null, ratingCount: optionalNumber(p.rating?.count), discount: null, image: p.image }));
  },
  mercadolibre: async (query, options) => {
    const data = await fetchJsonWithTimeout(`https://api.mercadolibre.com/sites/MLB/search?q=${encodeURIComponent(query)}&limit=${options.limit}`, options.signal);
    return (data.results ?? []).map((p: any) => ({ id: String(p.id), name: p.title, brand: mercadoLibreBrand(p.attributes), category: mercadoCategory(p.domain_id, p.title), tags: [...new Set([p.category_id, p.domain_id?.replace(/^MLB-/, ""), p.attributes?.[0]?.value_name, p.condition, p.shipping?.free_shipping ? "free-shipping" : null].filter(Boolean).map((tag: string) => tag.toLowerCase().replace(/[_-]+/g, " ").trim()))], price: optionalNumber(p.price), rating: null, stock: optionalNumber(p.available_quantity), reviews: null, salesCount: optionalNumber(p.sold_quantity), discount: p.original_price && p.price ? ((Number(p.original_price) - Number(p.price)) / Number(p.original_price)) * 100 : null, image: p.thumbnail, sourceUrl: p.permalink ?? null })).filter((p: Product) => options.category === "All categories" || p.category === options.category);
  },
  platzi: async (query, options) => {
    const data = await fetchJsonWithTimeout(`https://api.escuelajs.co/api/v1/products?offset=0&limit=200`, options.signal);
    const needle = query.trim().toLowerCase();
    return (data as any[]).filter((p) => (!needle || `${p.title} ${p.category?.name} ${p.description}`.toLowerCase().includes(needle)) && (options.category === "All categories" || p.category?.name === options.category)).slice(0, options.limit).map((p) => ({ id: Number(p.id) || 0, name: p.title || "Unnamed product", brand: p.category?.name || "Marketplace seller", category: p.category?.name || "Miscellaneous", tags: [p.category?.name, "marketplace", "escuelajs"].filter(Boolean).map((tag: string) => tag.toLowerCase()), price: optionalNumber(p.price), rating: null, stock: null, reviews: null, discount: null, image: p.images?.find((image: string) => /^https?:/.test(image)) || p.category?.image, sourceUrl: `https://api.escuelajs.co/api/v1/products/${p.id}` }));
  },
  coingecko: async (query, options) => {
    const categoryMap: Record<string, string> = { "Layer 1": "layer-1", "DeFi": "decentralized-finance-defi", "Meme": "meme-token", "Stablecoins": "stablecoins", "NFT": "non-fungible-tokens-nft", "Exchange": "exchange-based-tokens", "Gaming": "gaming", "Privacy": "privacy-coins" };
    const category = categoryMap[options.category] ? `&category=${categoryMap[options.category]}` : "";
    const data = await fetchJsonWithTimeout(`https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=${query.trim() ? 250 : options.limit}&page=1&sparkline=false${category}`, options.signal);
    const needle = query.trim().toLowerCase();
    return (data as any[]).filter((p) => !needle || `${p.name} ${p.symbol}`.toLowerCase().includes(needle)).slice(0, options.limit).map((p) => ({ id: String(p.id), name: p.name, brand: p.symbol?.toUpperCase() || "Crypto", category: options.category === "All categories" ? "Crypto Assets" : options.category, tags: [p.symbol?.toLowerCase(), "crypto", "token", "blockchain"].filter(Boolean), price: optionalNumber(p.current_price), rating: null, stock: null, reviews: null, marketCap: optionalNumber(p.market_cap), marketVolume: optionalNumber(p.total_volume), circulatingSupply: optionalNumber(p.circulating_supply), discount: null, image: p.image, sourceUrl: "https://www.coingecko.com/en/coins/" + p.id }));
  },
  makeup: async (query, options) => {
    const makeupCategoryMap: Record<string, string> = { Lipstick: "lipstick", Foundation: "foundation", Eyeliners: "eyeliner", Mascara: "mascara", Blush: "blush", Eyeshadow: "eyeshadow", Bronzer: "bronzer", Eyeliner: "eyeliner" };
    const category = options.category !== "All categories" && makeupCategoryMap[options.category] ? `&product_type=${encodeURIComponent(makeupCategoryMap[options.category])}` : "";
    const data = await fetchJsonWithTimeout(`https://makeup-api.herokuapp.com/api/v1/products.json?${category.replace(/^&/, "")}`, options.signal, 20_000, 1);
    const needle = query.trim().toLowerCase();
    return (data as any[]).filter((p) => !needle || `${p.name} ${p.brand} ${p.product_type}`.toLowerCase().includes(needle)).slice(0, options.limit).map((p, i) => ({ id: Number(p.id) || `beauty-${i + 1}`, name: p.name || "Unnamed beauty product", brand: p.brand || "Unknown brand", category: options.category !== "All categories" ? options.category : humanize(p.product_type || "Beauty"), tags: [p.brand, p.category, p.product_type, ...(p.tag_list ?? [])].filter(Boolean).map((tag: string) => String(tag).toLowerCase()), price: optionalNumber(p.price) || null, rating: optionalNumber(p.rating), stock: null, reviews: null, discount: null, image: p.api_featured_image ? String(p.api_featured_image).replace(/^\/\//, "https://") : p.image_link, sourceUrl: p.product_link ?? null }));
  },
  openlibrary: async (query, options) => {
    const subject = options.category !== "All categories" ? `&subject=${encodeURIComponent(options.category)}` : "";
    const data = await fetchJsonWithTimeout(`https://openlibrary.org/search.json?q=${encodeURIComponent(query)}&limit=${options.limit}${subject}&fields=key,title,author_name,first_publish_year,ratings_average,ratings_count,cover_i,subject`, options.signal, 15_000, 1);
    const terms = query.toLowerCase().split(/[^a-z0-9]+/).filter((term) => term.length > 1);
    return (data.docs ?? [])
      .filter((p: any) => {
        if (!terms.length) return true;
        const haystack = `${p.title ?? ""} ${p.author_name?.join(" ") ?? ""} ${p.subject?.join(" ") ?? ""}`.toLowerCase();
        return terms.every((term: string) => haystack.includes(term));
      })
      .map((p: any) => ({ id: String(p.key || `${p.title || "book"}:${p.author_name?.[0] || "unknown"}`), name: p.title || "Untitled", brand: p.author_name?.[0] || "Unknown author", category: options.category !== "All categories" ? options.category : humanize(p.subject?.[0] || "Books"), tags: (p.subject ?? []).slice(0, 8).map((tag: string) => tag.replace(/_/g, " ").toLowerCase()), price: null, publicationYear: optionalNumber(p.first_publish_year), rating: optionalNumber(p.ratings_average), stock: null, reviews: null, ratingCount: optionalNumber(p.ratings_count), discount: null, image: p.cover_i ? `https://covers.openlibrary.org/b/id/${p.cover_i}-M.jpg` : undefined, sourceUrl: p.key ? `https://openlibrary.org${p.key}` : null }))
      .slice(0, options.limit);
  },
  openfood: async (query, options) => {
    const category = options.category !== "All categories" ? `&tagtype_0=categories&tag_contains_0=contains&tag_0=${encodeURIComponent(options.category)}` : "";
    const data = await fetchJsonWithTimeout(`https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(query)}&search_simple=1&action=process&json=1&page_size=${options.limit}${category}`, options.signal, 15_000, 1);
    return (data.products ?? []).map((p: any, i: number) => { const nutritionGrade = normalizeNutritionGrade(p.nutriscore_grade); return { id: String(p.code || `${p.product_name ?? "product"}:${p.brands ?? ""}:${i}`), name: p.product_name || p.generic_name || "Unnamed product", brand: p.brands || "Unknown brand", category: options.category !== "All categories" ? options.category : humanize((p.categories_tags ?? []).filter((tag: string) => /^en:/i.test(tag)).at(-1) || p.categories_tags?.[0] || p.categories || "Food"), tags: [...new Set([...(p.categories_tags ?? []), ...(p.labels_tags ?? [])].slice(0, 12).map((tag: string) => tag.replace(/^en:/, "").replace(/[_-]+/g, " ").toLowerCase()))], price: null, packageQuantity: p.product_quantity ? { value: Number.parseFloat(String(p.product_quantity).replace(",", ".")), unit: String(p.product_quantity).match(/[a-zA-Z]+/)?.[0] ?? null } : null, rating: null, stock: null, reviews: null, nutritionGrade, scanCount: optionalNumber(p.unique_scans_n), discount: null, image: p.image_small_url, sourceUrl: p.url ?? (p.code ? `https://world.openfoodfacts.org/product/${p.code}` : null) }; });
  },
  webdata: async (query, options) => {
    const dataset = await fetchWebBooksDataset(options.signal);
    const needle = query.trim().toLowerCase();
    const rows = dataset.rows.filter((row) =>
      (!needle || `${row.title} ${row.category}`.toLowerCase().includes(needle)) &&
      (options.category === "All categories" || row.category === options.category)
    );
    return mapWebBooksRows(rows).slice(0, options.limit);
  },
};

export function catalogCacheKey(source: Source, query: string, category: string, limit: number): string {
  // Structured tuple serialization prevents delimiter collisions in user-controlled text.
  return JSON.stringify([source, query.trim().toLowerCase(), category, limit]);
}

type InFlightRequest = {
  promise: Promise<Product[]>;
  controller: AbortController;
  consumers: number;
  settled: boolean;
};

const inFlightRequests = new Map<string, InFlightRequest>();

function subscribeToRequest(request: InFlightRequest, signal?: AbortSignal): Promise<Product[]> {
  if (signal?.aborted) return Promise.reject(new DOMException("The request was cancelled", "AbortError"));
  request.consumers += 1;

  return new Promise((resolve, reject) => {
    let finished = false;
    const release = () => {
      if (finished) return;
      finished = true;
      signal?.removeEventListener("abort", onAbort);
      request.consumers -= 1;
      // A shared request is cancelled only after its final consumer leaves.
      if (!request.settled && request.consumers === 0) request.controller.abort();
    };
    const onAbort = () => {
      release();
      reject(new DOMException("The request was cancelled", "AbortError"));
    };

    signal?.addEventListener("abort", onAbort, { once: true });
    request.promise.then(
      (products) => { if (!finished) { release(); resolve(products); } },
      (error: unknown) => { if (!finished) { release(); reject(error); } }
    );
  });
}

export function fetchCatalog(source: Source, query: string, options: FetchOptions): Promise<Product[]> {
  if (options.signal?.aborted) {
    return Promise.reject(new DOMException("The request was cancelled", "AbortError"));
  }
  const key = catalogCacheKey(source, query, options.category, options.limit);
  let request = inFlightRequests.get(key);

  if (!request) {
    const controller = new AbortController();
    const requestOptions = { ...options, signal: controller.signal };
    const created: InFlightRequest = {
      controller,
      consumers: 0,
      settled: false,
      promise: (() => {
        const startedAt = Date.now();
        return adapters[source](query, requestOptions)
          .then((records) => {
            recordProviderHealth(source, true, Date.now() - startedAt);
            return normalizeCatalog(source, records);
          })
          .catch((error: unknown) => {
            if (!(error instanceof Error && error.name === "AbortError")) {
              recordProviderHealth(source, false, Date.now() - startedAt, error);
            }
            throw error;
          });
      })()
        .finally(() => {
          created.settled = true;
          if (inFlightRequests.get(key) === created) inFlightRequests.delete(key);
        }),
    };
    request = created;
    inFlightRequests.set(key, request);
  }

  return subscribeToRequest(request, options.signal);
}

export function clearCatalogRequest(key: string) {
  // The active effect owns cancellation; this only prevents future callers from reusing it.
  inFlightRequests.delete(key);
}

export function getFallback(source: Source, query: string): Product[] {
  const fallbacks: Record<Source, Product[]> = {
    dummy: [{ id: 1, name: "iPhone 15 Pro", brand: "Apple", category: "smartphones", price: 999, rating: 4.7, stock: 42, reviews: 128, discount: 8 }, { id: 2, name: "Galaxy S24 Ultra", brand: "Samsung", category: "smartphones", price: 1199, rating: 4.6, stock: 35, reviews: 96, discount: 5 }],
    fake: [{ id: 1, name: "Fjallraven — Foldsack Backpack", brand: "men's clothing", category: "men's clothing", price: 109.95, rating: 3.9, stock: null, reviews: null, ratingCount: null, discount: null }, { id: 2, name: "Slim Fit Cotton T-Shirt", brand: "men's clothing", category: "men's clothing", price: 22.3, rating: 4.1, stock: null, reviews: null, ratingCount: null, discount: null }],
    mercadolibre: [{ id: 1, name: "Apple iPhone 15", brand: "Unknown brand", category: "Smartphones", price: 899, rating: null, stock: null, reviews: null, salesCount: null, discount: null }, { id: 2, name: "Samsung Galaxy S24", brand: "Unknown brand", category: "Smartphones", price: 799, rating: null, stock: null, reviews: null, salesCount: null, discount: null }],
    platzi: [{ id: 1, name: "Classic Cotton Shirt", brand: "Clothes", category: "Clothes", price: 42, rating: null, stock: null, reviews: null, discount: null }, { id: 2, name: "Wireless Headphones", brand: "Electronics", category: "Electronics", price: 120, rating: null, stock: null, reviews: null, discount: null }],
    openlibrary: [{ id: 1, name: "Clean Code", brand: "Robert C. Martin", category: "Computer Programming", price: null, publicationYear: 2008, rating: null, stock: null, reviews: null, ratingCount: null, discount: null }, { id: 2, name: "Design Patterns", brand: "Erich Gamma", category: "Software Engineering", price: null, publicationYear: 1994, rating: null, stock: null, reviews: null, ratingCount: null, discount: null }],
    openfood: [{ id: 1, name: "Organic cereal", brand: "Natural Foods", category: "Breakfast Cereals", price: null, packageQuantity: { value: 500, unit: "g" }, rating: null, stock: null, reviews: null, nutritionGrade: null, scanCount: null, discount: null }, { id: 2, name: "Vegetable soup", brand: "Fresh Pantry", category: "Soups", price: null, packageQuantity: { value: 400, unit: "g" }, rating: null, stock: null, reviews: null, nutritionGrade: null, scanCount: null, discount: null }],
    coingecko: [{ id: 1, name: "Bitcoin", brand: "BTC", category: "Crypto Assets", price: 97000, rating: null, stock: null, reviews: null, marketCap: null, circulatingSupply: null, discount: null }, { id: 2, name: "Ethereum", brand: "ETH", category: "Crypto Assets", price: 3400, rating: null, stock: null, reviews: null, marketCap: null, circulatingSupply: null, discount: null }],
    makeup: [{ id: 1, name: "Matte Lipstick", brand: "Maybelline", category: "Lipstick", price: 8.99, rating: null, stock: null, reviews: null, discount: null }, { id: 2, name: "Fit Me Foundation", brand: "Maybelline", category: "Foundation", price: 7.99, rating: null, stock: null, reviews: null, discount: null }],
    webdata: [],
  };
  const withTags = fallbacks[source].map((p) => ({
    ...p,
    tags: [...new Set([p.category, p.brand, ...(p.tags ?? [])]
      .filter(Boolean)
      .map((tag) => String(tag).toLowerCase()))],
  }));
  const needle = query.trim().toLowerCase();
  const matched = needle
    ? withTags.filter((p) => `${p.name} ${p.brand} ${p.category}`.toLowerCase().includes(needle))
    : withTags;
  const selected = matched.length ? matched : withTags;
  return normalizeCatalog(source, selected);
}
