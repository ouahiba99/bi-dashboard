import assert from "node:assert/strict";
import test from "node:test";
import {
  analyticsProductKey, buildCategoryBenchmarks, detectMeasurementOutliers,
  getComparableMeasurement, getDataQualityFlags, measurementDimension,
} from "../src/engine/advancedAnalytics.ts";

const item = (id: number | string, value: number, currency = "USD", category = "Phones") => ({
  id, name: `item ${id}`, category,
  source: typeof id === "number" && id % 2 ? "dummy" as const : "fake" as const,
  measurements: [{ kind: "price" as const, value, currency }],
  rating: 4, ratingCount: 5, stock: 3, reviews: 10, sourceUrl: "https://example.test/item",
});

test("benchmarks combine only matching categories, metric kinds, and currencies", () => {
  const products = [
    item(1, 10), item(2, 20), item(3, 30), item(4, 100, "BRL"), item(5, 40, "USD", "Accessories"),
    { ...item(6, 200), source: "coingecko" as const, measurements: [{ kind: "crypto_price" as const, value: 200, currency: "USD" }] },
  ];
  const groups = buildCategoryBenchmarks(products);
  assert.equal(groups.length, 4);
  const phonesUsd = groups.find((group) => group.category === "Phones" && group.dimension === "USD" && group.measurementKind === "price");
  assert.equal(phonesUsd?.sampleCount, 3);
  assert.equal(phonesUsd?.median, 20);
  assert.equal(phonesUsd?.ratingCount, 3);
});

test("rating and availability coverage use provider-supported signals only", () => {
  const food = {
    id: "food-1", name: "Food", category: "Food", source: "openfood" as const,
    measurements: [{ kind: "package_quantity" as const, value: 500, unit: "g" }],
    rating: null, nutritionGrade: "a" as const, stock: null,
  };
  const retail = {
    ...item(1, 20), category: "Food", source: "platzi" as const,
    measurements: [{ kind: "price" as const, value: 20, currency: "USD" }],
    rating: null, stock: null,
  };
  const [benchmark] = buildCategoryBenchmarks([food, retail]);
  assert.equal(benchmark.ratingCount, 1);
  assert.equal(benchmark.ratingEligibleCount, 1);
  assert.equal(benchmark.availabilityCount, 0);
  assert.equal(benchmark.availabilityEligibleCount, 0);
});

test("package quantities with different or missing units are not combined", () => {
  const products = [
    { ...item(1, 500), source: "openfood" as const, measurements: [{ kind: "package_quantity" as const, value: 500, unit: "g" }] },
    { ...item(2, 1), source: "openfood" as const, measurements: [{ kind: "package_quantity" as const, value: 1, unit: "kg" }] },
    { ...item(3, 250), source: "openfood" as const, measurements: [{ kind: "package_quantity" as const, value: 250, unit: null }] },
  ];
  assert.equal(buildCategoryBenchmarks(products).length, 2);
  assert.equal(getComparableMeasurement(products[2]), null);
});

test("case-sensitive unit symbols are not silently combined", () => {
  const lower = { ...item(1, 1), source: "openfood" as const, measurements: [{ kind: "package_quantity" as const, value: 1, unit: "m" }] };
  const upper = { ...item(2, 1), source: "openfood" as const, measurements: [{ kind: "package_quantity" as const, value: 1, unit: "M" }] };
  assert.notEqual(measurementDimension(lower.measurements[0]), measurementDimension(upper.measurements[0]));
  assert.equal(buildCategoryBenchmarks([lower, upper]).length, 2);
});

test("IQR outlier detection flags unusual values without removing records", () => {
  const products = [10, 11, 12, 13, 14, 15, 16, 100].map((value, index) => item(index + 1, value));
  const flags = detectMeasurementOutliers(products);
  assert.deepEqual(flags.map((flag) => flag.id), [8]);
  assert.equal(flags[0].direction, "high");
  assert.equal(products.length, 8);
});

test("outlier detection leaves small groups unclassified", () => {
  assert.deepEqual(detectMeasurementOutliers([item(1, 1), item(2, 2), item(3, 100)]), []);
});

test("entity keys use provider identity rather than mutable display names", () => {
  assert.equal(analyticsProductKey({ ...item(7, 10), name: "Old title" }), analyticsProductKey({ ...item(7, 10), name: "Corrected title" }));
  assert.notEqual(analyticsProductKey(item(7, 10)), analyticsProductKey(item("7", 10)));
  assert.notEqual(analyticsProductKey(item(7, 10)), analyticsProductKey({ ...item(7, 10), source: "fake" }));
});

test("quality flags reflect provider capabilities instead of penalizing unsupported fields", () => {
  const food = {
    id: "food-1", name: "Food", category: "Food", source: "openfood" as const,
    measurements: [], rating: null, stock: null, reviews: null, nutritionGrade: null, scanCount: null, sourceUrl: null,
  };
  assert.deepEqual(getDataQualityFlags(food), [
    "measurement_unavailable", "nutrition_grade_unavailable", "activity_unavailable", "source_link_unavailable",
  ]);
  const crypto = {
    id: "coin-1", name: "Coin", category: "Crypto", source: "coingecko" as const,
    measurements: [{ kind: "crypto_price" as const, value: 1, currency: "USD" }],
    rating: null, stock: null, sourceUrl: "https://example.test/coin", marketVolume: 100,
  };
  assert.deepEqual(getDataQualityFlags(crypto), []);
});

test("missing supported values remain visible as flags rather than zeroes", () => {
  const product = { ...item(1, 0), measurements: [], rating: null, stock: null, reviews: null, sourceUrl: null };
  assert.deepEqual(getDataQualityFlags(product), [
    "measurement_unavailable", "rating_unavailable", "activity_unavailable", "availability_unavailable", "source_link_unavailable",
  ]);
});
