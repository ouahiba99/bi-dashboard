import type { Source } from "../domain/catalog.ts";

export const DASHBOARD_SOURCES = [
  "dummy",
  "fake",
  "mercadolibre",
  "platzi",
  "openlibrary",
  "openfood",
  "coingecko",
  "makeup",
  "webdata",
] as const satisfies readonly Source[];

/**
 * Providers that can no longer be queried from a static site. Their adapters and
 * saved data stay readable, but they are not offered in the UI or in comparisons.
 */
export const RETIRED_SOURCES: readonly Source[] = ["mercadolibre"];
export const ACTIVE_SOURCES: readonly Source[] = DASHBOARD_SOURCES.filter((source) => !RETIRED_SOURCES.includes(source));

export const DEFAULT_QUERY_BY_SOURCE: Record<Source, string> = {
  dummy: "phone",
  fake: "",
  mercadolibre: "phone",
  platzi: "",
  openlibrary: "history",
  openfood: "chocolate",
  coingecko: "",
  makeup: "",
  webdata: "",
};

export const DASHBOARD_SORTS = [
  "relevance",
  "price-low",
  "price-high",
  "rating",
  "reviews",
  "completeness",
] as const;

export const DASHBOARD_LIMITS = [10, 30, 50, 100] as const;
export const DASHBOARD_RATING_FILTERS = [0, 3, 4, 5] as const;

export type DashboardSort = (typeof DASHBOARD_SORTS)[number];
export type DashboardLimit = (typeof DASHBOARD_LIMITS)[number];
export type DashboardRatingFilter = (typeof DASHBOARD_RATING_FILTERS)[number];

export type DashboardViewState = {
  source: Source;
  query: string;
  category: string;
  tag: string;
  sort: DashboardSort;
  minRating: DashboardRatingFilter;
  limit: DashboardLimit;
};

export const DEFAULT_DASHBOARD_VIEW: DashboardViewState = {
  source: "dummy",
  query: DEFAULT_QUERY_BY_SOURCE.dummy,
  category: "All categories",
  tag: "All tags",
  sort: "relevance",
  minRating: 0,
  limit: 30,
};

function safeText(value: string | null, fallback: string, maximumLength: number): string {
  if (value === null) return fallback;
  return value.trim().slice(0, maximumLength);
}

function isSource(value: string | null): value is Source {
  return value !== null && (DASHBOARD_SOURCES as readonly string[]).includes(value);
}

function isSort(value: string | null): value is DashboardSort {
  return value !== null && (DASHBOARD_SORTS as readonly string[]).includes(value);
}

function isLimit(value: number): value is DashboardLimit {
  return (DASHBOARD_LIMITS as readonly number[]).includes(value);
}

function isRatingFilter(value: number): value is DashboardRatingFilter {
  return (DASHBOARD_RATING_FILTERS as readonly number[]).includes(value);
}

/**
 * Parses a dashboard view from a query string. Unknown or malformed values
 * fall back to safe defaults, while explicit empty search queries are kept.
 */
export function parseDashboardView(search: string): DashboardViewState {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const sourceValue = params.get("source");
  // An old link to a retired provider opens the default view instead of an error state.
  if (isSource(sourceValue) && RETIRED_SOURCES.includes(sourceValue)) return { ...DEFAULT_DASHBOARD_VIEW };
  const source = isSource(sourceValue) ? sourceValue : DEFAULT_DASHBOARD_VIEW.source;

  const limitValue = Number(params.get("limit"));
  const ratingValue = Number(params.get("minRating"));
  const sortValue = params.get("sort");

  return {
    source,
    query: safeText(params.get("q"), DEFAULT_QUERY_BY_SOURCE[source], 160),
    category: safeText(params.get("category"), "All categories", 120) || "All categories",
    tag: safeText(params.get("tag"), "All tags", 120) || "All tags",
    // Keep previously shared URLs working after correcting the label from quality to completeness.
    sort: sortValue === "quality" ? "completeness" : isSort(sortValue) ? sortValue : DEFAULT_DASHBOARD_VIEW.sort,
    minRating: isRatingFilter(ratingValue) ? ratingValue : DEFAULT_DASHBOARD_VIEW.minRating,
    limit: isLimit(limitValue) ? limitValue : DEFAULT_DASHBOARD_VIEW.limit,
  };
}

/**
 * Returns a compact, deterministic query string suitable for bookmarks and
 * share links. Defaults are omitted to keep copied URLs short.
 */
export function serializeDashboardView(view: DashboardViewState): string {
  const params = new URLSearchParams();

  if (view.source !== DEFAULT_DASHBOARD_VIEW.source) params.set("source", view.source);
  if (view.query !== DEFAULT_QUERY_BY_SOURCE[view.source]) params.set("q", view.query);
  if (view.category !== "All categories") params.set("category", view.category);
  if (view.tag !== "All tags") params.set("tag", view.tag);
  if (view.sort !== DEFAULT_DASHBOARD_VIEW.sort) params.set("sort", view.sort);
  if (view.minRating !== DEFAULT_DASHBOARD_VIEW.minRating) params.set("minRating", String(view.minRating));
  if (view.limit !== DEFAULT_DASHBOARD_VIEW.limit) params.set("limit", String(view.limit));

  const query = params.toString();
  return query ? `?${query}` : "";
}
