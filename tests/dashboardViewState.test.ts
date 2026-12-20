import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_DASHBOARD_VIEW,
  parseDashboardView,
  serializeDashboardView,
} from "../src/engine/dashboardViewState.ts";

test("default dashboard view is compact and round-trips", () => {
  assert.equal(serializeDashboardView(DEFAULT_DASHBOARD_VIEW), "");
  assert.deepEqual(parseDashboardView(""), DEFAULT_DASHBOARD_VIEW);
});

test("view links preserve source, query, category, tag, sort, rating and limit", () => {
  const expected = {
    source: "webdata",
    query: "the republic",
    category: "Philosophy",
    tag: "classic books",
    sort: "price-high",
    minRating: 4,
    limit: 50,
  } as const;

  const urlState = serializeDashboardView(expected);
  assert.deepEqual(parseDashboardView(urlState), expected);
});

test("source-specific default queries are restored when q is omitted", () => {
  assert.equal(parseDashboardView("?source=openlibrary").query, "history");
  assert.equal(parseDashboardView("?source=openfood").query, "chocolate");
  assert.equal(parseDashboardView("?source=coingecko").query, "");
});

test("an explicit empty query is distinct from an omitted query", () => {
  assert.equal(parseDashboardView("?source=dummy").query, "phone");
  assert.equal(parseDashboardView("?source=dummy&q=").query, "");
});

test("unsupported source, sort, rating and limit values fall back safely", () => {
  assert.deepEqual(
    parseDashboardView("?source=admin&sort=unknown&minRating=2&limit=999"),
    DEFAULT_DASHBOARD_VIEW,
  );
});

test("search/category/tag values are trimmed and length limited", () => {
  const value = parseDashboardView(
    `?q=%20${"x".repeat(200)}%20&category=%20${"c".repeat(150)}%20&tag=%20${"t".repeat(150)}%20`,
  );
  assert.equal(value.query.length, 160);
  assert.equal(value.category.length, 120);
  assert.equal(value.tag.length, 120);
});

test("URL encoding preserves non-ASCII categories and punctuation", () => {
  const expected = {
    ...DEFAULT_DASHBOARD_VIEW,
    source: "webdata",
    query: "l'été, poésie",
    category: "Littérature & Fiction",
  };
  assert.deepEqual(parseDashboardView(serializeDashboardView(expected)), expected);
});

test("query parameter order is stable", () => {
  const first = {
    ...DEFAULT_DASHBOARD_VIEW,
    source: "fake",
    query: "coat",
    category: "Clothing",
    tag: "winter",
    sort: "rating",
    minRating: 3,
    limit: 100,
  } as const;

  assert.equal(
    serializeDashboardView(first),
    "?source=fake&q=coat&category=Clothing&tag=winter&sort=rating&minRating=3&limit=100",
  );
});


test("legacy quality sort links are migrated to completeness sorting", () => {
  assert.equal(parseDashboardView("?sort=quality").sort, "completeness");
  assert.equal(parseDashboardView("?sort=completeness").sort, "completeness");
});
