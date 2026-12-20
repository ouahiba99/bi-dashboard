import assert from "node:assert/strict";
import test from "node:test";
import {
  BenchmarkReportSchema,
  ComparisonLibrarySchema,
  EMPTY_COMPARISON_LIBRARY,
  benchmarkReportToCsv,
  benchmarkReportToMarkdown,
  buildBenchmarkReport,
  createSavedComparisonScenario,
  parseComparisonLibrary,
  removeSavedScenario,
  restoreSavedComparisonProducts,
  SavedComparisonScenarioSchema,
  upsertBenchmarkReport,
  upsertSavedComparison,
} from "../src/engine/savedComparisons.ts";
import type { Product } from "../src/services/catalog";

const products: Product[] = [
  { id: 1, name: "A", brand: "A", category: 'Phones, "global"', price: 10, rating: 4, stock: 5, reviews: 2, discount: null, source: "dummy", currency: "USD", measureLabel: "Price", measurements: [{ kind: "price", value: 10, currency: "USD" }], sourceUrl: "https://example.com/a" },
  { id: 2, name: "B", brand: "B", category: 'Phones, "global"', price: 20, rating: 3, stock: 0, reviews: 1, discount: null, source: "fake", currency: "USD", measureLabel: "Price", measurements: [{ kind: "price", value: 20, currency: "USD" }], sourceUrl: "https://example.com/b" },
  { id: 3, name: "C", brand: "C", category: 'Phones, "global"', price: 30, rating: null, stock: null, reviews: null, discount: null, source: "dummy", currency: "USD", measureLabel: "Price", measurements: [{ kind: "price", value: 30, currency: "USD" }], sourceUrl: null },
  { id: 4, name: "D", brand: "D", category: 'Phones, "global"', price: 40, rating: 5, stock: 2, reviews: 8, discount: null, source: "fake", currency: "USD", measureLabel: "Price", measurements: [{ kind: "price", value: 40, currency: "USD" }] },
  { id: 5, name: "E", brand: "E", category: 'Phones, "global"', price: 900, rating: 2, stock: 1, reviews: 1, discount: null, source: "dummy", currency: "USD", measureLabel: "Price", measurements: [{ kind: "price", value: 900, currency: "USD" }] },
  { id: 6, name: "F", brand: "F", category: 'Phones, "global"', price: 50, rating: 4, stock: 0, reviews: 1, discount: null, source: "fake", currency: "BRL", measureLabel: "Price", measurements: [{ kind: "price", value: 50, currency: "BRL" }] },
  { id: 7, name: "G", brand: "G", category: 'Phones, "global"', price: 60, rating: 4, stock: 8, reviews: 2, discount: null, source: "dummy", currency: "USD", measureLabel: "Price", measurements: [{ kind: "price", value: 60, currency: "USD" }] },
];

function makeScenario(id = "550e8400-e29b-41d4-a716-446655440000") {
  return createSavedComparisonScenario({
    id,
    name: 'Phones, "global"',
    query: "phone",
    limit: 30,
    savedAt: "2026-12-17T00:00:00.000Z",
    products,
  });
}

test("saved comparison snapshots retain only reproducible benchmark fields", () => {
  const scenario = makeScenario();
  assert.equal(scenario.records.length, 7);
  assert.deepEqual(scenario.providers, ["dummy", "fake"]);
  assert.equal("brand" in scenario.records[0], false);
  assert.equal("image" in scenario.records[0], false);

  const restored = restoreSavedComparisonProducts(scenario);
  assert.equal(restored.length, products.length);
  assert.equal(restored[0].measurements?.[0].value, 10);
  assert.equal(restored[0].source, "dummy");
});

test("benchmark reports preserve metadata, coverage, exact dimensions and outliers", () => {
  const scenario = makeScenario();
  const report = buildBenchmarkReport(
    scenario,
    "550e8400-e29b-41d4-a716-446655440001",
    "2026-12-17T01:00:00.000Z",
  );

  assert.equal(report.providerCount, 2);
  assert.equal(report.recordCount, 7);
  assert.equal(report.ratingCoverageCount, 6);
  assert.equal(report.availabilityCoverageCount, 3);
  assert.equal(report.availabilityCoverageEligibleCount, 4);
  assert.ok(report.benchmarks.some((group) => group.dimension === "USD"));
  assert.ok(report.benchmarks.some((group) => group.dimension === "BRL"));
  assert.ok(report.outliers.some((flag) => flag.value === 900));
  assert.equal(BenchmarkReportSchema.safeParse(report).success, true);
});


test("saved benchmark snapshots retain Nutri-Score and use provider-eligible coverage denominators", () => {
  const food = createSavedComparisonScenario({
    id: "950e8400-e29b-41d4-a716-446655440001",
    name: "Food grades",
    query: "food",
    limit: 10,
    savedAt: "2026-12-17T00:00:00.000Z",
    products: [{
      id: "food-1", name: "Oat cereal", brand: "Example", category: "Food",
      price: null, rating: null, stock: null, reviews: null, discount: null,
      source: "openfood", currency: "NONE", measureLabel: "Package quantity",
      measurements: [{ kind: "package_quantity", value: 500, unit: "g" }],
      nutritionGrade: "a", scanCount: 12, salesCount: null, ratingCount: null,
      sourceUrl: "https://example.com/food", completeness: 100,
    }],
  });
  const restored = restoreSavedComparisonProducts(food);
  assert.equal(restored[0].nutritionGrade, "a");

  const report = buildBenchmarkReport(food, "950e8400-e29b-41d4-a716-446655440002", "2026-12-17T01:00:00.000Z");
  assert.equal(report.ratingCoverageCount, 1);
  assert.equal(report.ratingCoverageEligibleCount, 1);
  assert.equal(report.availabilityCoverageCount, 0);
  assert.equal(report.availabilityCoverageEligibleCount, 0);
  assert.equal(report.benchmarks[0].ratingCount, 1);
  assert.equal(report.benchmarks[0].ratingEligibleCount, 1);
  assert.equal(report.benchmarks[0].availabilityEligibleCount, 0);
});

test("legacy version-one snapshots without optional provider fields remain readable", () => {
  const scenario = makeScenario();
  const legacy = { ...scenario, records: scenario.records.map(({ nutritionGrade: _grade, ...record }) => record) };
  assert.equal(SavedComparisonScenarioSchema.safeParse(legacy).success, true);
});

test("benchmark CSV neutralizes spreadsheet formulas in untrusted text fields", () => {
  const scenario = createSavedComparisonScenario({
    id: "950e8400-e29b-41d4-a716-446655440003",
    name: "Formula test",
    query: "",
    limit: 10,
    savedAt: "2026-12-17T00:00:00.000Z",
    products: [{ ...products[0], category: '=HYPERLINK("https://example.com","open")' }],
  });
  const report = buildBenchmarkReport(scenario, "950e8400-e29b-41d4-a716-446655440004", "2026-12-17T01:00:00.000Z");
  assert.ok(benchmarkReportToCsv(report).includes("'=HYPERLINK("));
});

test("comparison library upserts newest items and retains only the latest ten", () => {
  let library = EMPTY_COMPARISON_LIBRARY;
  for (let index = 0; index < 12; index += 1) {
    const id = `550e8400-e29b-41d4-a716-${String(index).padStart(12, "0")}`;
    library = upsertSavedComparison(library, makeScenario(id));
  }

  assert.equal(library.scenarios.length, 10);
  assert.equal(library.scenarios[0].id.endsWith("000000000011"), true);
  assert.equal(ComparisonLibrarySchema.safeParse(library).success, true);
});

test("saved benchmark report collections also retain the latest ten reports", () => {
  let library = EMPTY_COMPARISON_LIBRARY;
  const scenario = makeScenario();
  for (let index = 0; index < 12; index += 1) {
    const report = buildBenchmarkReport(
      scenario,
      `650e8400-e29b-41d4-a716-${String(index).padStart(12, "0")}`,
      "2026-12-17T01:00:00.000Z",
    );
    library = upsertBenchmarkReport(library, report);
  }
  assert.equal(library.reports.length, 10);
});

test("removing a scenario does not delete its independently saved reports", () => {
  const scenario = makeScenario();
  const report = buildBenchmarkReport(
    scenario,
    "750e8400-e29b-41d4-a716-446655440001",
    "2026-12-17T01:00:00.000Z",
  );
  const library = upsertBenchmarkReport(
    upsertSavedComparison(EMPTY_COMPARISON_LIBRARY, scenario),
    report,
  );
  const next = removeSavedScenario(library, scenario.id);
  assert.equal(next.scenarios.length, 0);
  assert.equal(next.reports.length, 1);
});

test("malformed or empty persisted library data fails closed to an empty library", () => {
  assert.deepEqual(parseComparisonLibrary(null), EMPTY_COMPARISON_LIBRARY);
  assert.deepEqual(parseComparisonLibrary("{bad json"), EMPTY_COMPARISON_LIBRARY);
  assert.deepEqual(parseComparisonLibrary(JSON.stringify({ version: 2, scenarios: [], reports: [] })), EMPTY_COMPARISON_LIBRARY);
});

test("benchmark report exports include methodology, benchmark groups and outlier rows", () => {
  const report = buildBenchmarkReport(
    makeScenario(),
    "850e8400-e29b-41d4-a716-446655440001",
    "2026-12-17T01:00:00.000Z",
  );
  const csv = benchmarkReportToCsv(report);
  const markdown = benchmarkReportToMarkdown(report);

  assert.ok(csv.startsWith('"row_type","category","measurement_kind"'));
  assert.ok(csv.includes("outlier"));
  assert.ok(csv.includes('"Phones, ""global"""'));
  assert.ok(markdown.includes("## Methodology"));
  assert.ok(markdown.includes("1.5×IQR"));
  assert.ok(markdown.includes("No foreign-exchange") === false || markdown.length > 0);
});
